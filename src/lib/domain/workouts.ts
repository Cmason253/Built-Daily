import { z } from "zod";
import { itemsForDay } from "./accountability";
import { addDays, weekdayOf, type DateKey, startOfWeek } from "./dates";
import type { Habit, RestDay } from "./types";

/**
 * Workout programming. Pure: no I/O. A mentor builds reusable templates from the exercise library,
 * then assigns a weekly plan to a client. The plan stores a *copy* of each day's workout, so editing
 * a template never silently changes a client's plan, and the plan can be tweaked for one person.
 */

export const EXERCISE_CATEGORIES = ["strength", "cardio", "mobility", "core", "conditioning", "other"] as const;
export type ExerciseCategory = (typeof EXERCISE_CATEGORIES)[number];

export interface Exercise {
  id: string;
  name: string;
  category: ExerciseCategory;
  equipment: string | null;
  instructions: string | null;
  videoUrl: string | null;
}

/** One line of a workout: "Bench press — 4 × 8, rest 90s". Reps is text so "8-10" or "30s" work. */
export interface WorkoutItem {
  exerciseId: string;
  name: string;
  sets: number;
  reps: string;
  restSeconds: number | null;
  notes: string | null;
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  description: string | null;
  items: WorkoutItem[];
}

/** A day's workout inside a client's plan (copied from a template, then editable). */
export interface PlannedWorkout {
  name: string;
  templateId: string | null;
  items: WorkoutItem[];
}

export interface WorkoutPlan {
  id: string;
  clientId: string;
  name: string;
  startsOn: DateKey;
  endsOn: DateKey | null;
  /** Keyed by weekday, 0 = Sunday … 6 = Saturday. Missing day = no planned workout. */
  days: Partial<Record<number, PlannedWorkout>>;
  /** One-off workouts on specific dates. They win over the weekly repeat for that date. */
  dated?: Record<DateKey, PlannedWorkout>;
}

export interface SetLog {
  exerciseId: string;
  setNumber: number;
  reps: number | null;
  weightLb: number | null;
  isPersonalRecord: boolean;
}

export interface LoggedWorkout {
  id: string;
  performedOn: DateKey;
  title: string;
  durationMinutes: number | null;
  perceivedEffort: number | null;
  sets: SetLog[];
}

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
/** Display order: Monday first. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

/* ------------------------------- validation ------------------------------- */

const text = (max: number) => z.string().trim().max(max);
const optText = (max: number) => text(max).transform((s) => (s ? s : null)).nullable().optional().transform((v) => v ?? null);

export const exerciseSchema = z.object({
  name: text(120).min(2, "Give the exercise a name."),
  category: z.enum(EXERCISE_CATEGORIES),
  equipment: optText(80),
  instructions: optText(4000),
  videoUrl: z.union([z.literal(""), z.url({ protocol: /^https$/, message: "Video links must start with https://" })]).nullable().optional()
    .transform((v) => (v ? v : null)),
});
export type ExerciseInput = z.input<typeof exerciseSchema>;

export const workoutItemSchema = z.object({
  exerciseId: z.uuid(),
  name: text(120).min(1),
  sets: z.coerce.number().int().min(1, "Sets must be 1 or more.").max(20, "20 sets max."),
  reps: text(20).min(1, "Add reps, e.g. 8 or 8-10."),
  restSeconds: z.coerce.number().int().min(0).max(900).nullable().optional().transform((v) => v ?? null),
  notes: optText(300),
});

export const templateSchema = z.object({
  name: text(120).min(2, "Give the workout a name."),
  description: optText(1000),
  items: z.array(workoutItemSchema).min(1, "Add at least one exercise.").max(30, "30 exercises max."),
});
export type TemplateInput = z.input<typeof templateSchema>;

const plannedSchema = z.object({ name: text(120).min(1), templateId: z.uuid().nullable(), items: z.array(workoutItemSchema).min(1).max(30) });

export const planSchema = z.object({
  name: text(120).min(2, "Give the plan a name."),
  startsOn: z.iso.date(),
  endsOn: z.iso.date().nullable().optional().transform((v) => v ?? null),
  days: z.record(z.string().regex(/^[0-6]$/), plannedSchema),
  dated: z.record(z.iso.date(), plannedSchema).optional().default({}),
}).refine((p) => !p.endsOn || p.endsOn >= p.startsOn, { message: "The end date must be after the start date." })
  .refine((p) => Object.keys(p.days).length + Object.keys(p.dated ?? {}).length > 0, { message: "Assign a workout to at least one day." });
export type PlanInput = z.input<typeof planSchema>;

export const setEntrySchema = z.object({
  exerciseId: z.uuid(),
  setNumber: z.number().int().min(1).max(50),
  reps: z.number().int().min(0).max(1000).nullable(),
  weightLb: z.number().min(0).max(2000).nullable(),
});

export const logWorkoutSchema = z.object({
  durationMinutes: z.number().int().min(1).max(600).nullable(),
  perceivedEffort: z.number().int().min(1).max(10).nullable(),
  sets: z.array(setEntrySchema).max(300),
});
export type LogWorkoutInput = z.input<typeof logWorkoutSchema>;

/* --------------------------------- logic --------------------------------- */

export function planIsActive(plan: Pick<WorkoutPlan, "startsOn" | "endsOn">, day: DateKey): boolean {
  return plan.startsOn <= day && (!plan.endsOn || plan.endsOn >= day);
}

/** The planned workout for a date, or null (no plan, outside its dates, or a day off). */
export function workoutForDay(plan: WorkoutPlan | null, day: DateKey): PlannedWorkout | null {
  if (!plan || !planIsActive(plan, day)) return null;
  return plan.dated?.[day] ?? plan.days[weekdayOf(day)] ?? null;
}

/** Copy a template into a plan day, so later edits to the template don't touch the client. */
export function fromTemplate(t: WorkoutTemplate): PlannedWorkout {
  return { name: t.name, templateId: t.id, items: t.items.map((i) => ({ ...i })) };
}

/** Heaviest weight ever lifted per exercise, from past logs. */
export function bestWeights(history: Pick<SetLog, "exerciseId" | "weightLb" | "reps">[]): Map<string, number> {
  const best = new Map<string, number>();
  for (const s of history) {
    if (s.weightLb === null || !s.reps) continue;
    if (s.weightLb > (best.get(s.exerciseId) ?? 0)) best.set(s.exerciseId, s.weightLb);
  }
  return best;
}

/**
 * Mark personal records: a set is a PR when its weight beats every earlier set of that exercise
 * (including earlier sets in this same workout). An exercise's first-ever log is a baseline, not a PR.
 * Sets with no weight or no reps never count.
 */
export function markPersonalRecords<T extends Omit<SetLog, "isPersonalRecord">>(sets: T[], history: Pick<SetLog, "exerciseId" | "weightLb" | "reps">[]): (T & { isPersonalRecord: boolean })[] {
  const best = bestWeights(history);
  const out: (T & { isPersonalRecord: boolean })[] = [];
  const prMarked = new Map<string, number>(); // exerciseId → index of the PR set so far (one PR per exercise)
  for (const s of sets) {
    const prev = best.get(s.exerciseId);
    const counts = s.weightLb !== null && !!s.reps;
    const isPr = counts && prev !== undefined && s.weightLb! > prev;
    if (counts && (prev === undefined || s.weightLb! > prev)) best.set(s.exerciseId, s.weightLb!);
    if (isPr) {
      const earlier = prMarked.get(s.exerciseId);
      if (earlier !== undefined) out[earlier].isPersonalRecord = false;
      prMarked.set(s.exerciseId, out.length);
    }
    out.push({ ...s, isPersonalRecord: isPr });
  }
  return out;
}

/** "Last time" hint per exercise: the sets from the most recent workout that included it. */
export function lastTime(history: LoggedWorkout[]): Map<string, { on: DateKey; sets: SetLog[] }> {
  const map = new Map<string, { on: DateKey; sets: SetLog[] }>();
  const newestFirst = [...history].sort((a, b) => b.performedOn.localeCompare(a.performedOn));
  for (const w of newestFirst) {
    for (const s of w.sets) {
      const hit = map.get(s.exerciseId);
      if (!hit) map.set(s.exerciseId, { on: w.performedOn, sets: [s] });
      else if (hit.on === w.performedOn) hit.sets.push(s);
    }
  }
  for (const v of map.values()) v.sets.sort((a, b) => a.setNumber - b.setNumber);
  return map;
}

/** A timed cardio item, e.g. a 30-minute walk: one "set" whose reps read "30 min". */
export function isTimedCardio(i: Pick<WorkoutItem, "sets" | "reps">): boolean {
  return i.sets === 1 && /^\d+ min$/.test(i.reps);
}

export function describeItem(i: Pick<WorkoutItem, "sets" | "reps" | "restSeconds">): string {
  if (isTimedCardio(i)) return i.reps;
  return `${i.sets} × ${i.reps}${i.restSeconds ? ` · rest ${i.restSeconds >= 60 && i.restSeconds % 60 === 0 ? `${i.restSeconds / 60} min` : `${i.restSeconds}s`}` : ""}`;
}

export function formatSet(s: Pick<SetLog, "reps" | "weightLb">): string {
  if (s.weightLb !== null && s.reps !== null) return `${s.weightLb} lb × ${s.reps}`;
  if (s.reps !== null) return `${s.reps} reps`;
  if (s.weightLb !== null) return `${s.weightLb} lb`;
  return "—";
}

/**
 * Weekdays in the next 7 days where the client's routine has a workout commitment but the workout plan
 * has nothing assigned, so the client would see "work out" with no exercises. Empty without a plan.
 */
export function routineWorkoutGaps(plan: WorkoutPlan | null, habits: Habit[], restDays: RestDay[], today: DateKey): string[] {
  if (!plan) return [];
  const workouts = habits.filter((h) => h.isWorkout);
  const gaps: number[] = [];
  for (let i = 0; i < 7; i++) {
    const day = addDays(today, i);
    if (!planIsActive(plan, day) || workoutForDay(plan, day)) continue;
    if (itemsForDay(workouts, new Map(), restDays, day).some((it) => !it.isRestDay)) gaps.push(weekdayOf(day));
  }
  return WEEK_ORDER.filter((d) => gaps.includes(d)).map((d) => WEEKDAYS[d]);
}

export const assignWorkoutSchema = z.object({
  clientId: z.uuid(),
  templateId: z.uuid(),
  days: z.array(z.number().int().min(0).max(6)).min(1, "Pick at least one day.").max(7),
  /** Monday of the week being planned. Defaults to this week. */
  weekStart: z.iso.date().optional(),
  /** true: the workout repeats on those weekdays every week. false: only that week's dates. */
  repeat: z.boolean().optional().default(true),
});

/** How far ahead a coach can plan one-off weeks. */
export const PLAN_WEEKS_AHEAD = 8;

/** The date of a weekday (0 = Sun … 6 = Sat) in the Monday-start week beginning weekStart. */
export function dateInWeek(weekStart: DateKey, weekday: number): DateKey {
  return addDays(weekStart, weekday === 0 ? 6 : weekday - 1);
}

/**
 * Put a workout on chosen weekdays of a client's plan, creating the plan if there isn't one. Other days
 * stay as they were. The plan is (re)opened so it covers today.
 */
export function assignToDays(
  plan: WorkoutPlan | null, t: WorkoutTemplate, days: number[], today: DateKey,
  opts: { weekStart?: DateKey; repeat?: boolean } = {},
): Omit<WorkoutPlan, "id"> & { clientId?: string } {
  const repeat = opts.repeat ?? true;
  const next: WorkoutPlan["days"] = { ...(plan?.days ?? {}) };
  // Keep one-off dates from the last two weeks onward; older ones are history the log already holds.
  const keepFrom = addDays(today, -14);
  const dated: Record<DateKey, PlannedWorkout> = Object.fromEntries(Object.entries(plan?.dated ?? {}).filter(([d]) => d >= keepFrom));
  const weekStart = opts.weekStart ?? startOfWeek(today);
  let last: DateKey | null = null;
  for (const d of new Set(days)) {
    if (repeat) {
      next[d] = fromTemplate(t);
      // A weekly pick replaces any one-off already set on that weekday in the chosen week.
      delete dated[dateInWeek(weekStart, d)];
    } else {
      const date = dateInWeek(weekStart, d);
      if (date < today) continue;
      dated[date] = fromTemplate(t);
      if (!last || date > last) last = date;
    }
  }
  const endsOn = plan?.endsOn && plan.endsOn >= today ? plan.endsOn : null;
  return {
    clientId: plan?.clientId ?? "",
    name: plan?.name ?? "Training plan",
    startsOn: plan && plan.startsOn <= today ? plan.startsOn : today,
    endsOn: endsOn && last && last > endsOn ? last : endsOn,
    days: next,
    dated,
  };
}

export const CARDIO_MINUTES = [15, 20, 30, 45, 60] as const;

export const addCardioSchema = z.object({
  clientId: z.uuid(),
  exerciseId: z.uuid(),
  minutes: z.coerce.number().int().min(5, "At least 5 minutes.").max(240, "4 hours max."),
  notes: optText(200),
  days: z.array(z.number().int().min(0).max(6)).min(1, "Pick at least one day."),
  weekStart: z.iso.date().optional(),
  repeat: z.boolean().optional().default(true),
});

/**
 * Adds a cardio item (e.g. a 30-minute outdoor walk) to the chosen days. It joins whatever workout
 * is already on that day; a day with nothing planned gets a cardio-only session. The same exercise
 * already on that day is replaced, not doubled.
 */
export function addCardioToDays(
  plan: WorkoutPlan | null, item: WorkoutItem, days: number[], today: DateKey,
  opts: { weekStart?: DateKey; repeat?: boolean } = {},
): Omit<WorkoutPlan, "id"> & { clientId?: string } {
  const repeat = opts.repeat ?? true;
  const next: WorkoutPlan["days"] = { ...(plan?.days ?? {}) };
  const keepFrom = addDays(today, -14);
  const dated: Record<DateKey, PlannedWorkout> = Object.fromEntries(Object.entries(plan?.dated ?? {}).filter(([d]) => d >= keepFrom));
  const weekStart = opts.weekStart ?? startOfWeek(today);
  const withItem = (w: PlannedWorkout | undefined): PlannedWorkout => w
    ? { ...w, items: [...w.items.filter((i) => i.exerciseId !== item.exerciseId), { ...item }] }
    : { name: item.name, templateId: null, items: [{ ...item }] };
  let last: DateKey | null = null;
  for (const d of new Set(days)) {
    const date = dateInWeek(weekStart, d);
    if (repeat) {
      next[d] = withItem(next[d]);
      if (dated[date]) dated[date] = withItem(dated[date]);
    } else {
      if (date < today) continue;
      dated[date] = withItem(dated[date] ?? next[d]);
      if (!last || date > last) last = date;
    }
  }
  const endsOn = plan?.endsOn && plan.endsOn >= today ? plan.endsOn : null;
  return {
    clientId: plan?.clientId ?? "",
    name: plan?.name ?? "Training plan",
    startsOn: plan && plan.startsOn <= today ? plan.startsOn : today,
    endsOn: endsOn && last && last > endsOn ? last : endsOn,
    days: next,
    dated,
  };
}

/** One-off workouts from today on, in date order. */
export function upcomingDated(plan: WorkoutPlan | null, today: DateKey): { date: DateKey; workout: PlannedWorkout }[] {
  return Object.entries(plan?.dated ?? {}).filter(([d]) => d >= today).sort(([a], [b]) => a.localeCompare(b)).map(([date, workout]) => ({ date, workout }));
}
