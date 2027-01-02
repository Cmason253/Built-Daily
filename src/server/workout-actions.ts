"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireClient, requireStaff } from "@/lib/auth/viewer";
import { getNow } from "@/lib/config/env";
import { indexCompletions, itemsForDay } from "@/lib/domain/accountability";
import { addDays, formatDateKey, startOfWeek, toDateKey } from "@/lib/domain/dates";
import {
  PLAN_WEEKS_AHEAD, WEEK_ORDER, WEEKDAYS, addCardioSchema, addCardioToDays, assignToDays, assignWorkoutSchema, exerciseSchema, logWorkoutSchema, markPersonalRecords, planSchema, templateSchema, workoutForDay,
  type ExerciseInput, type LogWorkoutInput, type PlanInput, type TemplateInput,
} from "@/lib/domain/workouts";
import { getRepository } from "@/lib/repo";
import { getWorkoutStore, WorkoutUserError } from "@/lib/workouts/store";
import { notifyPlanUpdated } from "./notify-events";
import { coachGuard, failure, refreshClient, UserFacingError, type ActionResult } from "./shared";

/**
 * Workout designer. Library and templates: staff. A client's plan: their coach. Logging: the client.
 * Weights, reps and notes are never logged; audits carry ids only.
 */

const fail = (e: unknown, scope: string): ActionResult => failure(e instanceof WorkoutUserError ? new UserFacingError(e.message) : e, scope);
const refreshLibrary = () => revalidatePath("/mentor/workouts");

export async function addExercise(input: ExerciseInput): Promise<ActionResult> {
  try {
    const e = exerciseSchema.parse(input);
    const viewer = await requireStaff();
    const id = await (await getWorkoutStore()).addExercise(viewer.id, e);
    await (await getRepository()).writeAudit({ actorId: viewer.id, action: "workout.exercise_added", entityType: "exercises", entityId: id, clientId: null });
    refreshLibrary();
    return { ok: true, message: "Exercise added to the library." };
  } catch (e) {
    return fail(e, "workout exercise");
  }
}

export async function saveWorkoutTemplate(input: TemplateInput & { id?: string | null }): Promise<ActionResult> {
  try {
    const t = templateSchema.parse(input);
    const id = input.id ? z.uuid().parse(input.id) : undefined;
    const viewer = await requireStaff();
    const saved = await (await getWorkoutStore()).saveTemplate(viewer.id, { ...t, id });
    await (await getRepository()).writeAudit({ actorId: viewer.id, action: id ? "workout.template_updated" : "workout.template_created", entityType: "workout_templates", entityId: saved, clientId: null });
    refreshLibrary();
    return { ok: true, message: id ? "Workout saved." : "Workout created." };
  } catch (e) {
    return fail(e, "workout template");
  }
}

export async function deleteWorkoutTemplate(input: { id: string }): Promise<ActionResult> {
  try {
    const { id } = z.object({ id: z.uuid() }).parse(input);
    const viewer = await requireStaff();
    await (await getWorkoutStore()).deleteTemplate(id);
    await (await getRepository()).writeAudit({ actorId: viewer.id, action: "workout.template_deleted", entityType: "workout_templates", entityId: id, clientId: null });
    refreshLibrary();
    return { ok: true, message: "Workout deleted. Client plans that used it keep their copy." };
  } catch (e) {
    return fail(e, "workout template");
  }
}

export async function saveWorkoutPlan(input: { clientId: string; plan: PlanInput }): Promise<ActionResult> {
  try {
    const clientId = z.uuid().parse(input.clientId);
    const p = planSchema.parse(input.plan);
    const { viewer, repo } = await coachGuard(clientId);
    const days = Object.fromEntries(Object.entries(p.days).map(([k, v]) => [Number(k), v]));
    const id = await (await getWorkoutStore()).savePlan(viewer.id, { clientId, name: p.name, startsOn: p.startsOn, endsOn: p.endsOn, days, dated: p.dated });
    await repo.writeAudit({ actorId: viewer.id, action: "workout.plan_saved", entityType: "workout_plans", entityId: id, clientId });
    refreshClient(clientId);
    notifyPlanUpdated(clientId, viewer.profile.fullName, "workout plan");
    return { ok: true, message: "Workout plan saved." };
  } catch (e) {
    return fail(e, "workout plan");
  }
}

/** Quick assign: one workout onto chosen weekdays of the client's plan (creates the plan if needed). */
export async function assignWorkout(input: { clientId: string; templateId: string; days: number[]; weekStart?: string; repeat?: boolean }): Promise<ActionResult> {
  try {
    const a = assignWorkoutSchema.parse(input);
    const { viewer, repo } = await coachGuard(a.clientId);
    const store = await getWorkoutStore();
    const t = (await store.listTemplates()).find((x) => x.id === a.templateId);
    if (!t) throw new UserFacingError("That workout no longer exists.");
    const client = (await repo.loadClients([a.clientId], { includePrivateNotes: false, includePayments: false }))[0];
    const today = toDateKey(getNow(), client?.profile.timezone ?? viewer.profile.timezone);
    if (a.weekStart && (a.weekStart < startOfWeek(today) || a.weekStart > addDays(startOfWeek(today), PLAN_WEEKS_AHEAD * 7))) throw new UserFacingError("Pick a week from this week up to eight weeks out.");
    const next = assignToDays(await store.getPlan(a.clientId), t, a.days, today, { weekStart: a.weekStart, repeat: a.repeat });
    const id = await store.savePlan(viewer.id, { ...next, clientId: a.clientId });
    await repo.writeAudit({ actorId: viewer.id, action: "workout.assigned", entityType: "workout_plans", entityId: id, clientId: a.clientId });
    refreshClient(a.clientId);
    notifyPlanUpdated(a.clientId, viewer.profile.fullName, "workout plan");
    const dayNames = WEEK_ORDER.filter((d) => a.days.includes(d)).map((d) => WEEKDAYS[d]).join(", ");
    return { ok: true, message: a.repeat ? `${t.name} assigned to ${dayNames}, every week.` : `${t.name} scheduled for ${dayNames}, week of ${formatDateKey(a.weekStart ?? startOfWeek(today))}.` };
  } catch (e) {
    return fail(e, "workout assign");
  }
}

/** Adds cardio (walk, run, ride…) with a time to the chosen days, alongside any workout already there. */
export async function addCardio(input: { clientId: string; exerciseId: string; minutes: number; notes?: string | null; days: number[]; weekStart?: string; repeat?: boolean }): Promise<ActionResult> {
  try {
    const a = addCardioSchema.parse(input);
    const { viewer, repo } = await coachGuard(a.clientId);
    const store = await getWorkoutStore();
    const ex = (await store.listExercises()).find((x) => x.id === a.exerciseId);
    if (!ex) throw new UserFacingError("That activity no longer exists.");
    const client = (await repo.loadClients([a.clientId], { includePrivateNotes: false, includePayments: false }))[0];
    const today = toDateKey(getNow(), client?.profile.timezone ?? viewer.profile.timezone);
    if (a.weekStart && (a.weekStart < startOfWeek(today) || a.weekStart > addDays(startOfWeek(today), PLAN_WEEKS_AHEAD * 7))) throw new UserFacingError("Pick a week from this week up to eight weeks out.");
    const item = { exerciseId: ex.id, name: ex.name, sets: 1, reps: `${a.minutes} min`, restSeconds: null, notes: a.notes ?? null };
    const next = addCardioToDays(await store.getPlan(a.clientId), item, a.days, today, { weekStart: a.weekStart, repeat: a.repeat });
    const id = await store.savePlan(viewer.id, { ...next, clientId: a.clientId });
    await repo.writeAudit({ actorId: viewer.id, action: "workout.cardio_added", entityType: "workout_plans", entityId: id, clientId: a.clientId });
    refreshClient(a.clientId);
    notifyPlanUpdated(a.clientId, viewer.profile.fullName, "workout plan");
    return { ok: true, message: `${a.minutes}-minute ${ex.name.toLowerCase()} added${a.repeat ? " every week" : ` for the week of ${formatDateKey(a.weekStart ?? startOfWeek(today))}`}.` };
  } catch (e) {
    return fail(e, "workout cardio");
  }
}

export async function removeWorkoutPlan(input: { clientId: string }): Promise<ActionResult> {
  try {
    const clientId = z.uuid().parse(input.clientId);
    const { viewer, repo } = await coachGuard(clientId);
    await (await getWorkoutStore()).deletePlan(clientId);
    await repo.writeAudit({ actorId: viewer.id, action: "workout.plan_removed", entityType: "workout_plans", entityId: clientId, clientId });
    refreshClient(clientId);
    return { ok: true, message: "Workout plan removed." };
  } catch (e) {
    return fail(e, "workout plan");
  }
}

/**
 * Client logs today's planned workout. Flags personal records, and ticks today's scheduled workout
 * commitment (if any) so accountability stays in step without a second tap.
 */
export async function logPlannedWorkout(input: LogWorkoutInput): Promise<ActionResult> {
  try {
    const w = logWorkoutSchema.parse(input);
    const viewer = await requireClient();
    const repo = await getRepository();
    const store = await getWorkoutStore();
    const today = toDateKey(getNow(), viewer.profile.timezone);
    const plan = await store.getPlan(viewer.id);
    const planned = workoutForDay(plan, today);
    if (!planned) throw new UserFacingError("There's no planned workout for today.");
    const allowed = new Set(planned.items.map((i) => i.exerciseId));
    const sets = w.sets.filter((s) => allowed.has(s.exerciseId) && (s.reps !== null || s.weightLb !== null));
    if (!sets.length) throw new UserFacingError("Enter reps or weight for at least one set.");

    const marked = markPersonalRecords(sets, await store.allSets(viewer.id));
    const id = await store.logWorkout(viewer.id, {
      planId: plan!.id, performedOn: today, title: planned.name, durationMinutes: w.durationMinutes, perceivedEffort: w.perceivedEffort, sets: marked,
    });

    const [data] = await repo.loadClients([viewer.id], { includePrivateNotes: false, includePayments: false });
    const due = itemsForDay(data.habits.filter((h) => h.isWorkout), indexCompletions(data.completions), data.restDays, today)
      .find((i) => !i.isRestDay && i.completion?.status !== "completed");
    if (due) {
      await repo.upsertCompletion({ habitId: due.habit.id, clientId: viewer.id, date: today, status: "completed", valueNumeric: null, textResponse: null, clientNote: null, recordedBy: viewer.id });
    }
    await repo.writeAudit({ actorId: viewer.id, action: "workout.logged", entityType: "workout_sessions", entityId: id, clientId: viewer.id });
    refreshClient(viewer.id);
    const prs = marked.filter((s) => s.isPersonalRecord).length;
    return { ok: true, message: prs ? `Workout logged. ${prs} new personal record${prs > 1 ? "s" : ""}! 🏆` : "Workout logged. Nice work." };
  } catch (e) {
    return fail(e, "workout log");
  }
}
