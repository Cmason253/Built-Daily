"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireClient } from "@/lib/auth/viewer";
import { getNow } from "@/lib/config/env";
import { isScheduledOn } from "@/lib/domain/accountability";
import { addDays, toDateKey } from "@/lib/domain/dates";
import { getRepository } from "@/lib/repo";
import type { ActionResult } from "./mentor-actions";
import { notifyClientActivity, notifyMessageToMentor } from "./notify-events";

function fail(e: unknown): ActionResult {
  if (e instanceof z.ZodError) return { ok: false, error: "Please check your entry and try again." };
  console.error("client action failed", e instanceof Error ? e.name : "unknown");
  return { ok: false, error: "Something went wrong. Please try again." };
}

function refresh() {
  revalidatePath("/client", "layout");
  revalidatePath("/mentor", "layout");
}

/** Log, update or clear a commitment for today (or up to 2 days back). Only the owner may write. */
export async function setCommitment(input: {
  habitId: string;
  date: string;
  action: "complete" | "clear";
  value?: number | null;
  text?: string | null;
}): Promise<ActionResult> {
  try {
    const p = z
      .object({
        habitId: z.uuid(),
        date: z.iso.date(),
        action: z.enum(["complete", "clear"]),
        value: z.number().min(0).max(100000).nullable().optional(),
        text: z.string().trim().max(2000).nullable().optional(),
      })
      .parse(input);
    const viewer = await requireClient();
    const repo = await getRepository();
    const habit = await repo.getHabit(p.habitId);
    if (!habit || habit.clientId !== viewer.id) return { ok: false, error: "Commitment not found." };
    const today = toDateKey(getNow(), viewer.profile.timezone);
    if (p.date > today || p.date < addDays(today, -2)) return { ok: false, error: "You can log today or the previous two days." };
    if (!isScheduledOn(habit, p.date)) return { ok: false, error: "That commitment isn't scheduled for this day." };

    if (p.action === "clear") {
      await repo.deleteCompletion(habit.id, p.date);
    } else {
      if ((habit.completionType === "number" || habit.completionType === "duration") && (p.value === null || p.value === undefined)) {
        return { ok: false, error: "Enter a value." };
      }
      await repo.upsertCompletion({
        habitId: habit.id,
        clientId: viewer.id,
        date: p.date,
        status: "completed",
        valueNumeric: p.value ?? null,
        textResponse: p.text ?? null,
        clientNote: null,
        recordedBy: viewer.id,
      });
    }
    refresh();
    return { ok: true, message: p.action === "clear" ? "Cleared" : "Logged" };
  } catch (e) {
    return fail(e);
  }
}

/** Client moves a commitment (only where the mentor allowed it) or sets its reminder (always allowed). */
export async function adjustMyCommitment(input: { habitId: string; scheduledTime: string | null; dayBlock: string | null; reminder: boolean }): Promise<ActionResult> {
  try {
    const p = z
      .object({
        habitId: z.uuid(),
        scheduledTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 05:30.").nullable(),
        dayBlock: z.enum(["morning", "work", "family", "evening"]).nullable(),
        reminder: z.boolean(),
      })
      .parse(input);
    const viewer = await requireClient();
    const repo = await getRepository();
    const habit = await repo.getHabit(p.habitId);
    if (!habit || habit.clientId !== viewer.id || !habit.isActive) return { ok: false, error: "Commitment not found." };
    const canMove = !!habit.clientCanAdjust;
    const time = canMove ? p.scheduledTime : (habit.scheduledTime ?? null);
    if (p.reminder && !time) return { ok: false, error: "This commitment has no set time to remind you at." };
    await repo.adjustMyCommitment(viewer.id, habit.id, {
      scheduledTime: time,
      dayBlock: canMove ? p.dayBlock : (habit.dayBlock ?? null),
      reminderTime: p.reminder ? time : null,
      setSchedule: canMove,
    });
    refresh();
    return { ok: true, message: "Saved" };
  } catch (e) {
    return fail(e);
  }
}

export async function submitEveningCheckin(input: {
  wentWell: string;
  challenge: string;
  tomorrowFocus: string;
  notes?: string;
  requestMentor: boolean;
}): Promise<ActionResult> {
  try {
    const text = (max: number) => z.string().trim().max(max);
    const p = z
      .object({ wentWell: text(2000), challenge: text(2000), tomorrowFocus: text(1000), notes: text(2000).optional(), requestMentor: z.boolean() })
      .parse(input);
    if (!p.wentWell && !p.challenge && !p.tomorrowFocus) return { ok: false, error: "Answer at least one question." };
    const viewer = await requireClient();
    const repo = await getRepository();
    const today = toDateKey(getNow(), viewer.profile.timezone);
    await repo.upsertCheckin({
      clientId: viewer.id,
      date: today,
      wentWell: p.wentWell || null,
      challenge: p.challenge || null,
      tomorrowFocus: p.tomorrowFocus || null,
      notes: p.notes || null,
      mentorCheckinRequested: p.requestMentor,
    });
    if (p.requestMentor) {
      const mentorId = await repo.getMentorIdForClient(viewer.id);
      if (mentorId) notifyClientActivity(mentorId, viewer.id, viewer.profile.fullName, "checkin_request");
    }
    refresh();
    return { ok: true, message: p.requestMentor ? "Check-in saved. Your mentor will follow up during working hours." : "Check-in saved. Rest well." };
  } catch (e) {
    return fail(e);
  }
}

export async function sendClientMessage(input: { body: string }): Promise<ActionResult> {
  try {
    const p = z.object({ body: z.string().trim().min(1).max(8000) }).parse(input);
    const viewer = await requireClient();
    const repo = await getRepository();
    const mentorId = await repo.getMentorIdForClient(viewer.id);
    if (!mentorId) return { ok: false, error: "No mentor is assigned yet." };
    await repo.sendMessage({ clientId: viewer.id, mentorId, senderId: viewer.id, body: p.body });
    notifyMessageToMentor(mentorId, viewer.id, viewer.profile.fullName);
    refresh();
    return { ok: true, message: "Sent. Your mentor replies during working hours." };
  } catch (e) {
    return fail(e);
  }
}

export async function markMentorMessagesRead(): Promise<ActionResult> {
  try {
    const viewer = await requireClient();
    const repo = await getRepository();
    await repo.markMessagesRead(viewer.id, "mentor");
    revalidatePath("/client", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
