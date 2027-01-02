"use server";

import { z } from "zod";
import { AccessDeniedError } from "@/lib/dal/access";
import { applyScheduleChange, isScheduledOn, scheduleChanged } from "@/lib/domain/accountability";
import { addDays, type DateKey } from "@/lib/domain/dates";
import type { HabitSchedule } from "@/lib/domain/types";
import { coachGuard, failure, refreshClient, UserFacingError, type ActionResult } from "./shared";
import { notifyPlanUpdated } from "./notify-events";
import { getWorkoutStore } from "@/lib/workouts/store";
import { WEEKDAYS, WEEK_ORDER } from "@/lib/domain/workouts";

const dateKey = z.iso.date();
const optionalText = (max: number) =>
  z.string().trim().max(max).nullable().transform((v) => (v ? v : null));

const commitmentSchema = z
  .object({
    clientId: z.uuid(),
    habitId: z.uuid().nullable(),
    title: z.string().trim().min(2, "Give the commitment a title.").max(120),
    description: optionalText(500),
    pillar: z.enum(["mind", "body", "purpose", "faith"]),
    completionType: z.enum(["checkbox", "number", "duration", "text"]),
    targetValue: z.number().positive().max(100000).nullable(),
    targetUnit: optionalText(20),
    isWorkout: z.boolean(),
    frequency: z.enum(["days", "once"]),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7),
    oneTimeDate: dateKey.nullable(),
    startDate: dateKey,
    endDate: dateKey.nullable(),
    scheduledTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 05:30.").nullable().optional().default(null),
    dayBlock: z.enum(["morning", "work", "family", "evening"]).nullable().optional().default(null),
    reminder: z.boolean().optional().default(false),
    clientCanAdjust: z.boolean().optional().default(false),
  })
  .refine((v) => !v.reminder || !!v.scheduledTime, { message: "Set a time to send a reminder.", path: ["reminder"] })
  .refine((v) => v.frequency === "once" || v.daysOfWeek.length > 0, { message: "Pick at least one day.", path: ["daysOfWeek"] })
  .refine((v) => v.frequency === "days" || !!v.oneTimeDate, { message: "Pick the date.", path: ["oneTimeDate"] })
  .refine((v) => !v.endDate || v.endDate >= v.startDate, { message: "End date must be after the start date.", path: ["endDate"] });

export type CommitmentInput = z.input<typeof commitmentSchema>;

export async function saveCommitment(input: CommitmentInput): Promise<ActionResult> {
  try {
    const v = commitmentSchema.parse(input);
    const { viewer, repo, today } = await coachGuard(v.clientId);
    if (v.pillar === "faith") {
      const [data] = await repo.loadClients([v.clientId], { includePrivateNotes: false, includePayments: false });
      if (!data?.clientProfile.faithCommitmentsEnabled) throw new UserFacingError("Faith commitments are only added when the client has asked for them.");
    }
    const days = v.frequency === "once" ? [] : [...new Set(v.daysOfWeek)].sort();
    const oneTimeDate = v.frequency === "once" ? v.oneTimeDate : null;
    const fields = {
      title: v.title,
      description: v.description,
      pillar: v.pillar,
      completionType: v.completionType,
      targetValue: v.completionType === "checkbox" || v.completionType === "text" ? null : v.targetValue,
      targetUnit: v.completionType === "duration" ? "min" : v.completionType === "number" ? v.targetUnit : null,
      isWorkout: v.pillar === "body" && v.isWorkout,
      endDate: v.endDate,
      scheduledTime: v.scheduledTime,
      dayBlock: v.dayBlock,
      reminderTime: v.reminder && v.scheduledTime ? v.scheduledTime : null,
      clientCanAdjust: v.clientCanAdjust,
    };

    if (!v.habitId) {
      if (v.startDate < addDays(today, -7)) throw new UserFacingError("Start date can be at most a week in the past.");
      const start = oneTimeDate && oneTimeDate < v.startDate ? oneTimeDate : v.startDate;
      const id = await repo.createHabit({ ...fields, clientId: v.clientId, createdBy: viewer.id, startDate: start, daysOfWeek: days, oneTimeDate });
      await repo.writeAudit({ actorId: viewer.id, action: "commitment.create", entityType: "habit", entityId: id, clientId: v.clientId });
      refreshClient(v.clientId);
      notifyPlanUpdated(v.clientId, viewer.profile.fullName, "commitments");
      return { ok: true, message: "Commitment added" };
    }

    const habit = await repo.getHabit(v.habitId);
    if (!habit || habit.clientId !== v.clientId) throw new AccessDeniedError();
    const next = { daysOfWeek: days, oneTimeDate };
    let schedules: HabitSchedule[] | undefined;
    if (scheduleChanged(habit, next)) {
      // Not started yet → rewrite freely. Started → change applies from today; history is preserved.
      schedules = habit.startDate >= today
        ? [{ from: habit.startDate, to: null, daysOfWeek: days, oneTimeDate }]
        : applyScheduleChange(habit, next, today);
    }
    await repo.updateHabit(habit.id, fields, schedules);
    await repo.writeAudit({ actorId: viewer.id, action: "commitment.update", entityType: "habit", entityId: habit.id, clientId: v.clientId });
    refreshClient(v.clientId);
    notifyPlanUpdated(v.clientId, viewer.profile.fullName, "commitments");
    return { ok: true, message: schedules ? "Saved · new schedule starts today" : "Commitment saved" };
  } catch (e) {
    return failure(e, "commitment");
  }
}

const habitRef = z.object({ clientId: z.uuid(), habitId: z.uuid() });

async function loadOwnedHabit(clientId: string, habitId: string) {
  const ctx = await coachGuard(clientId);
  const habit = await ctx.repo.getHabit(habitId);
  if (!habit || habit.clientId !== clientId) throw new AccessDeniedError();
  return { ...ctx, habit };
}

/** End a commitment. History stays; it simply stops being scheduled. */
export async function endCommitment(input: { clientId: string; habitId: string }): Promise<ActionResult> {
  try {
    const { clientId, habitId } = habitRef.parse(input);
    const { viewer, repo, habit, today } = await loadOwnedHabit(clientId, habitId);
    const fields = { title: habit.title, description: habit.description, pillar: habit.pillar, completionType: habit.completionType, targetValue: habit.targetValue, targetUnit: habit.targetUnit, isWorkout: habit.isWorkout };
    const [data] = await repo.loadClients([clientId], { includePrivateNotes: false, includePayments: false });
    const hasHistory = !!data?.completions.some((c) => c.habitId === habit.id);
    if (habit.startDate >= today && !hasHistory) {
      await repo.updateHabit(habit.id, { ...fields, endDate: null, isActive: false }); // never used: nothing to keep
    } else {
      await repo.updateHabit(habit.id, { ...fields, endDate: habit.startDate >= today ? habit.startDate : addDays(today, -1) });
    }
    await repo.writeAudit({ actorId: viewer.id, action: "commitment.end", entityType: "habit", entityId: habit.id, clientId });
    refreshClient(clientId);
    return { ok: true, message: "Commitment ended · history kept" };
  } catch (e) {
    return failure(e, "commitment");
  }
}

/** Restart an ended commitment from today. The gap is not counted as missed. */
export async function restartCommitment(input: { clientId: string; habitId: string }): Promise<ActionResult> {
  try {
    const { clientId, habitId } = habitRef.parse(input);
    const { viewer, repo, habit, today } = await loadOwnedHabit(clientId, habitId);
    const fields = { title: habit.title, description: habit.description, pillar: habit.pillar, completionType: habit.completionType, targetValue: habit.targetValue, targetUnit: habit.targetUnit, isWorkout: habit.isWorkout, endDate: null };
    if (!habit.isActive) {
      // Removed before it was ever used (e.g. undo right after "End") — simply bring it back.
      await repo.updateHabit(habit.id, { ...fields, isActive: true });
      refreshClient(clientId);
      return { ok: true, message: "Commitment restored" };
    }
    if (!habit.endDate || habit.endDate >= today) throw new UserFacingError("This commitment is still active.");
    const current = { daysOfWeek: habit.daysOfWeek, oneTimeDate: habit.oneTimeDate };
    if (current.oneTimeDate) throw new UserFacingError("One-time commitments can't be restarted — add a new one.");
    // Close history at the end date, leave an unscheduled gap, resume today.
    let schedules = applyScheduleChange(habit, { daysOfWeek: [], oneTimeDate: null }, addDays(habit.endDate, 1));
    schedules = applyScheduleChange({ ...habit, schedules }, current, today);
    await repo.updateHabit(habit.id, fields, schedules);
    await repo.writeAudit({ actorId: viewer.id, action: "commitment.restart", entityType: "habit", entityId: habit.id, clientId });
    refreshClient(clientId);
    return { ok: true, message: "Commitment restarted" };
  } catch (e) {
    return failure(e, "commitment");
  }
}

/** Mark a rest day (workout commitments leave the denominator). Window: last 7 days to 30 days ahead. */
export async function setRestDay(input: { clientId: string; date: string; on: boolean }): Promise<ActionResult> {
  try {
    const v = z.object({ clientId: z.uuid(), date: dateKey, on: z.boolean() }).parse(input);
    const { viewer, repo, today } = await coachGuard(v.clientId);
    if (v.date < addDays(today, -7) || v.date > addDays(today, 30)) throw new UserFacingError("Rest days can be set from a week ago to 30 days ahead.");
    await repo.setRestDay({ clientId: v.clientId, date: v.date, on: v.on, createdBy: viewer.id });
    await repo.writeAudit({ actorId: viewer.id, action: v.on ? "rest_day.add" : "rest_day.remove", entityType: "rest_day", entityId: null, clientId: v.clientId });
    refreshClient(v.clientId);
    return { ok: true, message: v.on ? "Rest day set" : "Rest day removed" };
  } catch (e) {
    return failure(e, "rest day");
  }
}

/** Excuse or reschedule a scheduled commitment for a day, or clear that mark. Window: last 7 days + today. */
export async function setCommitmentException(input: { clientId: string; habitId: string; date: string; status: "excused" | "rescheduled" | "clear" }): Promise<ActionResult> {
  try {
    const v = z.object({ clientId: z.uuid(), habitId: z.uuid(), date: dateKey, status: z.enum(["excused", "rescheduled", "clear"]) }).parse(input);
    const { viewer, repo, habit, today } = await loadOwnedHabit(v.clientId, v.habitId);
    if (v.date > today || v.date < addDays(today, -7)) throw new UserFacingError("Only the last 7 days can be adjusted.");
    if (!isScheduledOn(habit, v.date as DateKey)) throw new UserFacingError("That commitment wasn't scheduled that day.");
    if (v.status === "clear") await repo.deleteCompletion(habit.id, v.date);
    else await repo.upsertCompletion({ habitId: habit.id, clientId: v.clientId, date: v.date, status: v.status, valueNumeric: null, textResponse: null, clientNote: null, recordedBy: viewer.id });
    await repo.writeAudit({ actorId: viewer.id, action: `commitment.${v.status}`, entityType: "habit", entityId: habit.id, clientId: v.clientId });
    refreshClient(v.clientId);
    return { ok: true, message: v.status === "clear" ? "Cleared" : v.status === "excused" ? "Excused · not counted" : "Rescheduled · not counted" };
  } catch (e) {
    return failure(e, "commitment");
  }
}

/**
 * Makes the client's workout commitment land on the same weekdays as their workout plan, so the routine
 * and the plan line up. The change applies from today; past days keep their history.
 */
export async function matchWorkoutDaysToPlan(input: { clientId: string }): Promise<ActionResult> {
  try {
    const v = z.object({ clientId: z.uuid() }).parse(input);
    const { viewer, repo, today } = await coachGuard(v.clientId);
    const plan = await (await getWorkoutStore()).getPlan(v.clientId);
    const days = plan ? Object.keys(plan.days).map(Number).filter((d) => plan.days[d]).sort() : [];
    if (days.length === 0) throw new UserFacingError("The workout plan has no weekly days yet. Assign a workout with \u201cRepeat every week\u201d first.");
    const [data] = await repo.loadClients([v.clientId], { includePrivateNotes: false, includePayments: false });
    const habit = (data?.habits ?? []).filter((h) => h.isWorkout && h.isActive && (!h.endDate || h.endDate >= today)).sort((a, b) => a.sortOrder - b.sortOrder)[0];
    const label = WEEK_ORDER.filter((d) => days.includes(d)).map((d) => WEEKDAYS[d]).join(", ");
    if (!habit) {
      const id = await repo.createHabit({
        clientId: v.clientId, createdBy: viewer.id, startDate: today, daysOfWeek: days, oneTimeDate: null,
        title: "Workout", description: null, pillar: "body", completionType: "checkbox", targetValue: null, targetUnit: null,
        isWorkout: true, endDate: null, scheduledTime: null, dayBlock: null, reminderTime: null, clientCanAdjust: true,
      });
      await repo.writeAudit({ actorId: viewer.id, action: "commitment.create", entityType: "habit", entityId: id, clientId: v.clientId });
    } else {
      const next = { daysOfWeek: days, oneTimeDate: null };
      if (!scheduleChanged(habit, next)) return { ok: true, message: `Already on ${label}.` };
      const schedules: HabitSchedule[] = habit.startDate >= today ? [{ from: habit.startDate, to: null, daysOfWeek: days, oneTimeDate: null }] : applyScheduleChange(habit, next, today);
      await repo.updateHabit(habit.id, {
        title: habit.title, description: habit.description, pillar: habit.pillar, completionType: habit.completionType, targetValue: habit.targetValue, targetUnit: habit.targetUnit,
        isWorkout: true, endDate: habit.endDate, scheduledTime: habit.scheduledTime ?? null, dayBlock: habit.dayBlock ?? null, reminderTime: habit.reminderTime ?? null, clientCanAdjust: habit.clientCanAdjust ?? false,
      }, schedules);
      await repo.writeAudit({ actorId: viewer.id, action: "commitment.update", entityType: "habit", entityId: habit.id, clientId: v.clientId });
    }
    refreshClient(v.clientId);
    notifyPlanUpdated(v.clientId, viewer.profile.fullName, "commitments");
    return { ok: true, message: `Workout commitment now on ${label}, matching the plan.` };
  } catch (e) {
    return failure(e, "commitment");
  }
}
