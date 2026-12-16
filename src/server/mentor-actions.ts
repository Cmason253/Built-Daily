"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/viewer";
import { getNow } from "@/lib/config/env";
import { assertCanCoachClient, AccessDeniedError } from "@/lib/dal/access";
import { toDateKey } from "@/lib/domain/dates";
import { snoozeUntil } from "@/lib/domain/priorities";
import { getRepository } from "@/lib/repo";
import { notifyMessageToClient, notifyPlanUpdated } from "./notify-events";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

const uuid = z.uuid();
const priorityKey = z.string().min(3).max(200);
const level = z.enum(["high", "medium", "low"]);

async function guard(clientId: string) {
  const viewer = await requireStaff();
  const repo = await getRepository();
  await assertCanCoachClient(viewer, clientId, repo);
  return { viewer, repo };
}

/** A priority key must belong to the client it claims (prevents acting on other clients' keys). */
async function checkKey(key: string, clientId: string, repo: Awaited<ReturnType<typeof getRepository>>, mentorId: string) {
  if (key.startsWith(`${clientId}:`)) return;
  if (key.startsWith("task:")) {
    const task = await repo.getMentorTask(key.slice(5));
    if (task && task.clientId === clientId && task.mentorId === mentorId) return;
  }
  throw new AccessDeniedError();
}

function fail(e: unknown): ActionResult {
  if (e instanceof AccessDeniedError) return { ok: false, error: "Not found or not permitted." };
  if (e instanceof z.ZodError) return { ok: false, error: "Please check the form and try again." };
  console.error("mentor action failed", e instanceof Error ? e.name : "unknown"); // no payloads in logs
  return { ok: false, error: "Something went wrong. Please try again." };
}

function refresh(clientId?: string) {
  revalidatePath("/mentor", "layout"); // includes the Messages badge and inbox
  revalidatePath("/mentor/clients");
  if (clientId) revalidatePath(`/mentor/clients/${clientId}`);
}

export async function completePriority(input: { key: string; clientId: string }): Promise<ActionResult> {
  try {
    const { key, clientId } = z.object({ key: priorityKey, clientId: uuid }).parse(input);
    const { viewer, repo } = await guard(clientId);
    await checkKey(key, clientId, repo, viewer.id);
    if (key.startsWith("task:")) await repo.setMentorTaskCompleted(key.slice(5), true);
    await repo.upsertPriorityAction({ mentorId: viewer.id, clientId, priorityKey: key, status: "completed", snoozedUntil: null });
    await repo.writeAudit({ actorId: viewer.id, action: "priority.complete", entityType: "priority", entityId: key, clientId });
    refresh(clientId);
    return { ok: true, message: "Marked complete" };
  } catch (e) {
    return fail(e);
  }
}

export async function reopenPriority(input: { key: string; clientId: string }): Promise<ActionResult> {
  try {
    const { key, clientId } = z.object({ key: priorityKey, clientId: uuid }).parse(input);
    const { viewer, repo } = await guard(clientId);
    await checkKey(key, clientId, repo, viewer.id);
    if (key.startsWith("task:")) await repo.setMentorTaskCompleted(key.slice(5), false);
    await repo.upsertPriorityAction({ mentorId: viewer.id, clientId, priorityKey: key, status: null, snoozedUntil: null });
    refresh(clientId);
    return { ok: true, message: "Restored" };
  } catch (e) {
    return fail(e);
  }
}

export async function snoozePriority(input: { key: string; clientId: string; preset: string }): Promise<ActionResult> {
  try {
    const { key, clientId, preset } = z
      .object({ key: priorityKey, clientId: uuid, preset: z.enum(["afternoon", "tomorrow", "next_week"]) })
      .parse(input);
    const { viewer, repo } = await guard(clientId);
    await checkKey(key, clientId, repo, viewer.id);
    const settings = await repo.getMentorSettings(viewer.id);
    const now = getNow();
    const until = snoozeUntil(preset, now, settings.timezone, settings, toDateKey(now, settings.timezone));
    await repo.upsertPriorityAction({ mentorId: viewer.id, clientId, priorityKey: key, status: "snoozed", snoozedUntil: until.toISOString() });
    refresh(clientId);
    return { ok: true, message: preset === "afternoon" ? "Snoozed until afternoon review" : preset === "tomorrow" ? "Snoozed until next morning review" : "Snoozed until next week" };
  } catch (e) {
    return fail(e);
  }
}

export async function overridePriorityLevel(input: { key: string; clientId: string; level: string | null }): Promise<ActionResult> {
  try {
    const p = z.object({ key: priorityKey, clientId: uuid, level: level.nullable() }).parse(input);
    const { viewer, repo } = await guard(p.clientId);
    await checkKey(p.key, p.clientId, repo, viewer.id);
    await repo.upsertPriorityAction({ mentorId: viewer.id, clientId: p.clientId, priorityKey: p.key, status: null, snoozedUntil: null, levelOverride: p.level });
    refresh(p.clientId);
    return { ok: true, message: p.level ? `Priority set to ${p.level}` : "Priority reset" };
  } catch (e) {
    return fail(e);
  }
}

const statusSchema = z.enum(["on_track", "needs_check_in", "priority_follow_up", "paused", "graduated"]);

export async function updateClientStatus(input: { clientId: string; status: string }): Promise<ActionResult> {
  try {
    const p = z.object({ clientId: uuid, status: statusSchema }).parse(input);
    const { viewer, repo } = await guard(p.clientId);
    await repo.updateClientStatus(p.clientId, p.status);
    await repo.writeAudit({ actorId: viewer.id, action: "client.status_update", entityType: "client_profile", entityId: p.clientId, clientId: p.clientId });
    refresh(p.clientId);
    return { ok: true, message: "Status updated" };
  } catch (e) {
    return fail(e);
  }
}

export async function addSessionNote(input: { clientId: string; visibility: string; body: string }): Promise<ActionResult> {
  try {
    const p = z
      .object({ clientId: uuid, visibility: z.enum(["private", "client"]), body: z.string().trim().min(1).max(20000) })
      .parse(input);
    const { viewer, repo } = await guard(p.clientId);
    await repo.insertNote({ clientId: p.clientId, authorId: viewer.id, visibility: p.visibility, body: p.body });
    await repo.writeAudit({ actorId: viewer.id, action: "note.create", entityType: "session_note", entityId: null, clientId: p.clientId });
    if (p.visibility === "client") notifyPlanUpdated(p.clientId, viewer.profile.fullName, "notes");
    refresh(p.clientId);
    revalidatePath("/client/mentor");
    return { ok: true, message: p.visibility === "private" ? "Private note saved" : "Note shared with client" };
  } catch (e) {
    return fail(e);
  }
}

export async function acknowledgeCheckin(input: { checkinId: string; clientId: string }): Promise<ActionResult> {
  try {
    const p = z.object({ checkinId: uuid, clientId: uuid }).parse(input);
    const { viewer, repo } = await guard(p.clientId);
    const checkin = await repo.getCheckin(p.checkinId);
    if (!checkin || checkin.clientId !== p.clientId) throw new AccessDeniedError();
    await repo.acknowledgeCheckin(p.checkinId);
    await repo.writeAudit({ actorId: viewer.id, action: "checkin.acknowledge", entityType: "daily_checkin", entityId: p.checkinId, clientId: p.clientId });
    refresh(p.clientId);
    return { ok: true, message: "Check-in acknowledged" };
  } catch (e) {
    return fail(e);
  }
}

export async function sendMentorMessage(input: { clientId: string; body: string; priorityKey?: string }): Promise<ActionResult> {
  try {
    const p = z.object({ clientId: uuid, body: z.string().trim().min(1).max(8000), priorityKey: priorityKey.optional() }).parse(input);
    const { viewer, repo } = await guard(p.clientId);
    await repo.sendMessage({ clientId: p.clientId, mentorId: viewer.id, senderId: viewer.id, body: p.body });
    notifyMessageToClient(p.clientId, viewer.profile.fullName);
    await repo.markMessagesRead(p.clientId, "client");
    if (p.priorityKey) {
      await checkKey(p.priorityKey, p.clientId, repo, viewer.id);
      await repo.upsertPriorityAction({ mentorId: viewer.id, clientId: p.clientId, priorityKey: p.priorityKey, status: "completed", snoozedUntil: null });
    }
    await repo.writeAudit({ actorId: viewer.id, action: "message.send", entityType: "message", entityId: null, clientId: p.clientId });
    refresh(p.clientId);
    revalidatePath("/client/mentor");
    return { ok: true, message: "Message sent" };
  } catch (e) {
    return fail(e);
  }
}

export async function markMessagesRead(input: { clientId: string }): Promise<ActionResult> {
  try {
    const p = z.object({ clientId: uuid }).parse(input);
    const { repo } = await guard(p.clientId);
    await repo.markMessagesRead(p.clientId, "client");
    refresh(p.clientId);
    return { ok: true, message: "Marked as read" };
  } catch (e) {
    return fail(e);
  }
}

export async function createMentorTask(input: {
  clientId: string | null;
  title: string;
  notes?: string;
  priority: string;
  showInPriorities: boolean;
  dueDate?: string | null;
}): Promise<ActionResult> {
  try {
    const p = z
      .object({
        clientId: uuid.nullable(),
        title: z.string().trim().min(2).max(200),
        notes: z.string().trim().max(2000).optional(),
        priority: level,
        showInPriorities: z.boolean(),
        dueDate: z.iso.date().nullable().optional(),
      })
      .parse(input);
    const viewer = await requireStaff();
    const repo = await getRepository();
    if (p.clientId) await assertCanCoachClient(viewer, p.clientId, repo);
    await repo.insertMentorTask({
      mentorId: viewer.id,
      clientId: p.clientId,
      title: p.title,
      notes: p.notes || null,
      priority: p.priority,
      showInPriorities: p.showInPriorities && !!p.clientId,
      dueDate: p.dueDate ?? null,
    });
    refresh(p.clientId ?? undefined);
    return { ok: true, message: p.showInPriorities && p.clientId ? "Added to Today's Priorities" : "Task added" };
  } catch (e) {
    return fail(e);
  }
}

export async function setTaskCompleted(input: { taskId: string; completed: boolean }): Promise<ActionResult> {
  try {
    const p = z.object({ taskId: uuid, completed: z.boolean() }).parse(input);
    const viewer = await requireStaff();
    const repo = await getRepository();
    const task = await repo.getMentorTask(p.taskId);
    if (!task || (task.mentorId !== viewer.id && !viewer.isAdmin)) throw new AccessDeniedError();
    await repo.setMentorTaskCompleted(p.taskId, p.completed);
    refresh(task.clientId ?? undefined);
    return { ok: true, message: p.completed ? "Task completed" : "Task reopened" };
  } catch (e) {
    return fail(e);
  }
}
