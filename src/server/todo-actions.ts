"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireClient } from "@/lib/auth/viewer";
import { getNow } from "@/lib/config/env";
import { AccessDeniedError } from "@/lib/dal/access";
import { addDays, toDateKey } from "@/lib/domain/dates";
import { todoOn, todoSchema, type TodoInput } from "@/lib/domain/todos";
import { getRepository } from "@/lib/repo";
import { getTodoStore } from "@/lib/todos/store";
import { notifyPlanUpdated } from "./notify-events";
import { coachGuard, failure, refreshClient, UserFacingError, type ActionResult } from "./shared";

/** Personal to-dos: the client's own, never commitments, never counted toward Daily Execution. */

const MAX_TODOS = 40;

async function clientToday() {
  const viewer = await requireClient();
  const repo = await getRepository();
  const profile = await repo.getProfile(viewer.id);
  if (!profile) throw new UserFacingError("Your profile isn't ready yet.");
  return { viewer, repo, today: toDateKey(getNow(), profile.timezone) };
}

function refresh(clientId: string) {
  revalidatePath("/client");
  revalidatePath(`/mentor/clients/${clientId}`);
}

export async function saveMyTodo(input: TodoInput): Promise<ActionResult> {
  try {
    const v = todoSchema.parse(input);
    const { viewer, repo, today } = await clientToday();
    const store = await getTodoStore();
    if (v.repeat === "once" && (v.date < today || v.date > addDays(today, 365))) throw new UserFacingError("Pick today or a day in the next year.");
    if (v.id) {
      const cur = await store.get(v.id);
      if (!cur || cur.clientId !== viewer.id) throw new AccessDeniedError();
    } else if ((await store.list(viewer.id)).length >= MAX_TODOS) {
      throw new UserFacingError(`You can keep up to ${MAX_TODOS} to-dos. Delete a few you're done with first.`);
    }
    const id = await store.save({
      id: v.id, clientId: viewer.id, title: v.title, scheduledTime: v.scheduledTime,
      oneTimeDate: v.repeat === "once" ? v.date : null,
      daysOfWeek: v.repeat === "days" ? [...new Set(v.daysOfWeek)].sort() : [],
    });
    await repo.writeAudit({ actorId: viewer.id, action: v.id ? "todo.update" : "todo.create", entityType: "client_todo", entityId: id, clientId: viewer.id });
    refresh(viewer.id);
    return { ok: true, message: v.id ? "To-do saved." : "Added to your day." };
  } catch (e) {
    return failure(e, "todo");
  }
}

export async function deleteMyTodo(input: { id: string }): Promise<ActionResult> {
  try {
    const v = z.object({ id: z.uuid() }).parse(input);
    const { viewer, repo } = await clientToday();
    const store = await getTodoStore();
    const cur = await store.get(v.id);
    if (!cur || cur.clientId !== viewer.id) throw new AccessDeniedError();
    await store.remove(v.id);
    await repo.writeAudit({ actorId: viewer.id, action: "todo.delete", entityType: "client_todo", entityId: v.id, clientId: viewer.id });
    refresh(viewer.id);
    return { ok: true, message: "To-do deleted." };
  } catch (e) {
    return failure(e, "todo");
  }
}

export async function setMyTodoDone(input: { id: string; done: boolean }): Promise<ActionResult> {
  try {
    const v = z.object({ id: z.uuid(), done: z.boolean() }).parse(input);
    const { viewer, repo, today } = await clientToday();
    const store = await getTodoStore();
    const cur = await store.get(v.id);
    if (!cur || cur.clientId !== viewer.id) throw new AccessDeniedError();
    if (!todoOn(cur, today)) throw new UserFacingError("That to-do isn't on today.");
    await store.setCheck(viewer.id, v.id, today, v.done);
    await repo.writeAudit({ actorId: viewer.id, action: v.done ? "todo.checked" : "todo.unchecked", entityType: "client_todo", entityId: v.id, clientId: viewer.id });
    refresh(viewer.id);
    return { ok: true, message: v.done ? "Done." : "Unchecked." };
  } catch (e) {
    return failure(e, "todo");
  }
}

/**
 * Mentor turns a client's to-do into a real commitment: same title, time and days, in the pillar the
 * mentor picks. The to-do is removed so it doesn't show twice.
 */
export async function makeTodoCommitment(input: { clientId: string; todoId: string; pillar: "mind" | "body" | "purpose" }): Promise<ActionResult> {
  try {
    const v = z.object({ clientId: z.uuid(), todoId: z.uuid(), pillar: z.enum(["mind", "body", "purpose"]) }).parse(input);
    const { viewer, repo, today } = await coachGuard(v.clientId);
    const store = await getTodoStore();
    const t = await store.get(v.todoId);
    if (!t || t.clientId !== v.clientId) throw new AccessDeniedError();
    if (t.oneTimeDate && t.oneTimeDate < today) throw new UserFacingError("That to-do's day has passed.");
    const id = await repo.createHabit({
      clientId: v.clientId, createdBy: viewer.id, startDate: t.oneTimeDate && t.oneTimeDate < today ? t.oneTimeDate : today,
      daysOfWeek: t.oneTimeDate ? [] : t.daysOfWeek, oneTimeDate: t.oneTimeDate,
      title: t.title.length >= 2 ? t.title : `${t.title} (to-do)`, description: null, pillar: v.pillar, completionType: "checkbox", targetValue: null, targetUnit: null,
      isWorkout: false, endDate: null, scheduledTime: t.scheduledTime, dayBlock: null, reminderTime: null, clientCanAdjust: true,
    });
    await store.remove(t.id);
    await repo.writeAudit({ actorId: viewer.id, action: "todo.made_commitment", entityType: "habit", entityId: id, clientId: v.clientId });
    refreshClient(v.clientId);
    notifyPlanUpdated(v.clientId, viewer.profile.fullName, "commitments");
    return { ok: true, message: "Now a commitment. It counts toward their Daily Execution from today." };
  } catch (e) {
    return failure(e, "todo");
  }
}
