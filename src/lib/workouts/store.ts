import "server-only";
import { randomUUID } from "node:crypto";
import { dataMode } from "../config/env";
import { DEMO_IDS } from "../demo/seed";
import type { DateKey } from "../domain/dates";
import type {
  Exercise, ExerciseCategory, LoggedWorkout, PlannedWorkout, SetLog, WorkoutItem, WorkoutPlan, WorkoutTemplate,
} from "../domain/workouts";
import { createSupabaseServerClient } from "../supabase/server";

/**
 * Exercise library, workout templates, client plans and set-by-set logs.
 * The Supabase implementation runs as the signed-in user, so RLS (migration 3) is the final word:
 * the library is readable by everyone signed in; templates are staff-only; a plan is readable by the
 * client and their coach and written by the coach; logs are written by the client and read by their
 * coach. The demo implementation relies on the DAL and actions, which check access first.
 */
export interface WorkoutStore {
  listExercises(): Promise<Exercise[]>;
  addExercise(byUserId: string, e: Omit<Exercise, "id">): Promise<string>;
  listTemplates(): Promise<WorkoutTemplate[]>;
  saveTemplate(byUserId: string, t: Omit<WorkoutTemplate, "id"> & { id?: string }): Promise<string>;
  deleteTemplate(id: string): Promise<void>;
  /** The client's current plan (most recently saved), if any. */
  getPlan(clientId: string): Promise<WorkoutPlan | null>;
  savePlan(byUserId: string, plan: Omit<WorkoutPlan, "id">): Promise<string>;
  deletePlan(clientId: string): Promise<void>;
  /** Most recent first. */
  listLogged(clientId: string, limit: number): Promise<LoggedWorkout[]>;
  /** Every logged set, for personal-record checks. */
  allSets(clientId: string): Promise<Pick<SetLog, "exerciseId" | "weightLb" | "reps">[]>;
  logWorkout(clientId: string, w: { planId: string | null; performedOn: DateKey; title: string; durationMinutes: number | null; perceivedEffort: number | null; sets: SetLog[] }): Promise<string>;
}

export class WorkoutUserError extends Error {}

export async function getWorkoutStore(): Promise<WorkoutStore> {
  return dataMode() === "supabase" ? supabaseWorkoutStore() : demoWorkoutStore();
}

/* ---------------------------------- demo ---------------------------------- */

/** Starter library (mirrors migration 25, which seeds the same list in Supabase). */
export const STARTER_EXERCISES: [string, ExerciseCategory, string | null][] = [
  ["Back squat", "strength", "Barbell"], ["Goblet squat", "strength", "Dumbbell"], ["Front squat", "strength", "Barbell"],
  ["Deadlift", "strength", "Barbell"], ["Romanian deadlift", "strength", "Barbell"], ["Trap bar deadlift", "strength", "Trap bar"],
  ["Walking lunge", "strength", "Dumbbells"], ["Bulgarian split squat", "strength", "Dumbbells"], ["Leg press", "strength", "Machine"],
  ["Hip thrust", "strength", "Barbell"], ["Bench press", "strength", "Barbell"], ["Incline dumbbell press", "strength", "Dumbbells"],
  ["Push-up", "strength", "Bodyweight"], ["Overhead press", "strength", "Barbell"], ["Seated dumbbell shoulder press", "strength", "Dumbbells"],
  ["Pull-up", "strength", "Bodyweight"], ["Lat pulldown", "strength", "Cable"], ["Barbell row", "strength", "Barbell"],
  ["One-arm dumbbell row", "strength", "Dumbbell"], ["Seated cable row", "strength", "Cable"], ["Face pull", "strength", "Cable"],
  ["Dumbbell curl", "strength", "Dumbbells"], ["Triceps pushdown", "strength", "Cable"], ["Farmer carry", "conditioning", "Dumbbells"],
  ["Plank", "core", "Bodyweight"], ["Dead bug", "core", "Bodyweight"], ["Pallof press", "core", "Cable"], ["Hanging knee raise", "core", "Bodyweight"],
  ["Kettlebell swing", "conditioning", "Kettlebell"], ["Rower intervals", "conditioning", "Rower"], ["Assault bike intervals", "conditioning", "Air bike"],
  ["Incline walk", "cardio", "Treadmill"], ["Easy run", "cardio", null], ["Zone 2 bike", "cardio", "Bike"],
  ["Hip flexor stretch", "mobility", null], ["World's greatest stretch", "mobility", null], ["Thoracic rotation", "mobility", null],
  // Migration 36
  ["Quad extension", "strength", "Machine"],
  ["Hamstring curl", "strength", "Machine"],
  ["Step-up", "strength", "Box"],
  ["Chest press machine", "strength", "Machine"],
  ["Incline chest press machine", "strength", "Machine"],
  ["Chest fly machine", "strength", "Machine"],
  ["Cable chest fly", "strength", "Cable"],
  ["Biceps curl machine", "strength", "Machine"],
  ["Dips", "strength", "Dip bars"],
  ["Dumbbell hammer curl", "strength", "Dumbbells"],
  ["Cable biceps curl", "strength", "Cable"],
  ["Overhead triceps extension", "strength", "Dumbbell"],
  ["Single-arm cable triceps extension", "strength", "Cable"],
  ["Shoulder press machine", "strength", "Machine"],
  ["Dumbbell lateral raise", "strength", "Dumbbells"],
  ["Dumbbell front raise", "strength", "Dumbbells"],
  ["Rear delt machine", "strength", "Machine"],
  // At home, no equipment (migration 37)
  ["Bodyweight squat", "strength", "Bodyweight"], ["Reverse lunge", "strength", "Bodyweight"], ["Glute bridge", "strength", "Bodyweight"],
  ["Jumping jacks", "cardio", "Bodyweight"], ["Mountain climbers", "conditioning", "Bodyweight"], ["Superman", "core", "Bodyweight"],
  ["Pike push-up", "strength", "Bodyweight"], ["Wall sit", "strength", "Bodyweight"], ["Bird dog", "core", "Bodyweight"],
  ["Calf raise", "strength", "Bodyweight"], ["Chair dip", "strength", "Chair"], ["Knee push-up", "strength", "Bodyweight"],
  ["High knees", "cardio", "Bodyweight"],
  // Migration 43
  ["Outdoor walk", "cardio", null], ["Outdoor run", "cardio", null], ["Hike", "cardio", null], ["Bike ride", "cardio", "Bike"],
  // At home with bands, dumbbells, and abs (migration 46)
  ["Door-anchored band row", "strength", "Resistance band + door anchor"],
  ["Door-anchored band chest press", "strength", "Resistance band + door anchor"],
  ["Door-anchored band chest fly", "strength", "Resistance band + door anchor"],
  ["Door-anchored band triceps pushdown", "strength", "Resistance band + door anchor"],
  ["Door-anchored band lat pulldown", "strength", "Resistance band + door anchor"],
  ["Door-anchored band face pull", "strength", "Resistance band + door anchor"],
  ["Band biceps curl", "strength", "Resistance band"],
  ["Band overhead press", "strength", "Resistance band"],
  ["Band squat", "strength", "Resistance band"],
  ["Band Romanian deadlift", "strength", "Resistance band"],
  ["Band pull-apart", "strength", "Resistance band"],
  ["Band lateral raise", "strength", "Resistance band"],
  ["Dumbbell floor press", "strength", "Dumbbells"],
  ["Dumbbell Romanian deadlift", "strength", "Dumbbells"],
  ["Dumbbell bent-over row", "strength", "Dumbbells"],
  ["Standing dumbbell shoulder press", "strength", "Dumbbells"],
  ["Dumbbell thruster", "conditioning", "Dumbbells"],
  ["Dumbbell skull crusher", "strength", "Dumbbells"],
  ["Dumbbell renegade row", "strength", "Dumbbells"],
  ["Crunch", "core", "Bodyweight"],
  ["Bicycle crunch", "core", "Bodyweight"],
  ["Russian twist", "core", "Bodyweight"],
  ["Lying leg raise", "core", "Bodyweight"],
  ["Side plank", "core", "Bodyweight"],
  ["Flutter kicks", "core", "Bodyweight"],
  ["Reverse crunch", "core", "Bodyweight"],
  ["Hollow hold", "core", "Bodyweight"],
];

/** Ready-made at-home workouts (the five migration 37 adds live, then eight more from migration 46): [name, description, [exercise, sets, reps, rest]]. */
export const HOME_TEMPLATES: [string, string, [string, number, string, number][]][] = [
  ["Home: Beginner Full Body", "No equipment. A gentle start for the first few weeks: about 25 minutes.", [["Bodyweight squat", 3, "10", 60], ["Knee push-up", 3, "8", 60], ["Glute bridge", 3, "12", 60], ["Bird dog", 3, "8 each side", 45], ["Wall sit", 3, "20s", 45], ["Calf raise", 2, "15", 45]]],
  ["Home: Full Body", "No equipment. Legs, push, core and a cardio finisher: about 30 minutes.", [["Bodyweight squat", 3, "15", 60], ["Push-up", 3, "AMRAP", 60], ["Reverse lunge", 3, "10 each leg", 60], ["Glute bridge", 3, "15", 60], ["Plank", 3, "30s", 45], ["Mountain climbers", 3, "30s", 45]]],
  ["Home: Lower Body", "No equipment. Squats, lunges and glutes: about 30 minutes.", [["Bodyweight squat", 4, "15", 60], ["Reverse lunge", 3, "12 each leg", 60], ["Glute bridge", 3, "20", 60], ["Wall sit", 3, "45s", 60], ["Calf raise", 3, "20", 45]]],
  ["Home: Upper Body & Core", "Just a chair. Push, shoulders, triceps and core: about 30 minutes.", [["Push-up", 4, "AMRAP", 75], ["Pike push-up", 3, "8", 75], ["Chair dip", 3, "12", 60], ["Superman", 3, "12", 45], ["Dead bug", 3, "10 each side", 45], ["Plank", 3, "45s", 45]]],
  ["Home: 20-Minute HIIT", "No equipment. Work hard for the time shown, rest 20 seconds, go again.", [["Jumping jacks", 4, "40s", 20], ["Mountain climbers", 4, "30s", 20], ["Bodyweight squat", 4, "20", 20], ["High knees", 4, "30s", 20], ["Push-up", 4, "10", 20]]],
  ["Home: Dumbbell Full Body", "Just dumbbells. Squat, push, pull, hinge and core: about 40 minutes.", [["Goblet squat", 3, "12", 75], ["Dumbbell floor press", 3, "10", 75], ["Dumbbell bent-over row", 3, "10", 75], ["Dumbbell Romanian deadlift", 3, "10", 75], ["Standing dumbbell shoulder press", 3, "10", 60], ["Plank", 3, "30s", 45]]],
  ["Home: Dumbbell Upper Body", "Just dumbbells. Chest, back, shoulders and arms: about 40 minutes.", [["Dumbbell floor press", 4, "10", 75], ["One-arm dumbbell row", 3, "10 each arm", 60], ["Standing dumbbell shoulder press", 3, "10", 60], ["Dumbbell lateral raise", 3, "12", 45], ["Dumbbell curl", 3, "12", 45], ["Dumbbell skull crusher", 3, "12", 45]]],
  ["Home: Dumbbell Lower Body", "Dumbbells and a chair. Squats, lunges and hinges: about 40 minutes.", [["Goblet squat", 4, "12", 75], ["Dumbbell Romanian deadlift", 3, "10", 75], ["Walking lunge", 3, "10 each leg", 60], ["Bulgarian split squat", 3, "8 each leg", 60], ["Glute bridge", 3, "15", 45], ["Calf raise", 3, "20", 45]]],
  ["Home: Band Upper Body (door anchor)", "A resistance band and a door anchor. Rows, presses, flies and arms: about 35 minutes.", [["Door-anchored band row", 4, "12", 60], ["Door-anchored band chest press", 3, "12", 60], ["Door-anchored band chest fly", 3, "12", 60], ["Door-anchored band lat pulldown", 3, "12", 60], ["Door-anchored band face pull", 3, "15", 45], ["Door-anchored band triceps pushdown", 3, "15", 45], ["Band biceps curl", 3, "15", 45]]],
  ["Home: Band Full Body", "Just a resistance band (and a door anchor). Legs, push and pull: about 30 minutes.", [["Band squat", 3, "15", 60], ["Band Romanian deadlift", 3, "12", 60], ["Door-anchored band chest press", 3, "12", 60], ["Door-anchored band row", 3, "12", 60], ["Band overhead press", 3, "12", 45], ["Band pull-apart", 3, "15", 45]]],
  ["Home: Dumbbell & Band Total Body", "Dumbbells plus a band with a door anchor: about 35 minutes.", [["Dumbbell thruster", 3, "10", 75], ["Door-anchored band row", 3, "12", 60], ["Dumbbell renegade row", 3, "8 each arm", 60], ["Door-anchored band chest fly", 3, "12", 60], ["Band lateral raise", 3, "15", 45], ["Dead bug", 3, "10 each side", 45]]],
  ["Home: Abs & Core", "No equipment. Abs, obliques and core strength: about 20 minutes.", [["Crunch", 3, "15", 45], ["Bicycle crunch", 3, "20", 45], ["Lying leg raise", 3, "12", 45], ["Russian twist", 3, "20", 45], ["Side plank", 3, "30s each side", 45], ["Plank", 3, "45s", 45]]],
  ["Home: 10-Minute Abs", "No equipment. Move straight through, rest 20 seconds between rounds.", [["Flutter kicks", 2, "30s", 20], ["Reverse crunch", 2, "15", 20], ["Bicycle crunch", 2, "30s", 20], ["Hollow hold", 2, "20s", 20], ["Mountain climbers", 2, "30s", 20]]],
];

interface DemoWorkouts {
  exercises: Exercise[];
  templates: WorkoutTemplate[];
  plans: (WorkoutPlan & { createdAt: number })[];
  logged: (LoggedWorkout & { clientId: string })[];
}
const g = globalThis as unknown as { __bdWorkouts?: DemoWorkouts };

function seedDemo(): DemoWorkouts {
  const exercises: Exercise[] = STARTER_EXERCISES.map(([name, category, equipment]) => ({ id: randomUUID(), name, category, equipment, instructions: null, videoUrl: null }));
  const ex = (n: string) => exercises.find((e) => e.name === n)!;
  const item = (n: string, sets: number, reps: string, restSeconds: number | null = 90): WorkoutItem => ({ exerciseId: ex(n).id, name: n, sets, reps, restSeconds, notes: null });
  const upper: WorkoutTemplate = { id: randomUUID(), name: "Upper Body A", description: "Push/pull strength day.", items: [item("Bench press", 4, "6-8", 120), item("Barbell row", 4, "8"), item("Seated dumbbell shoulder press", 3, "10"), item("Face pull", 3, "15", 60)] };
  const lower: WorkoutTemplate = { id: randomUUID(), name: "Lower Body A", description: "Squat-focused leg day.", items: [item("Back squat", 4, "5", 150), item("Romanian deadlift", 3, "8", 120), item("Walking lunge", 3, "10 each"), item("Plank", 3, "45s", 60)] };
  const full: WorkoutTemplate = { id: randomUUID(), name: "Full Body Express", description: "45 minutes when the day gets away from you.", items: [item("Goblet squat", 3, "12", 60), item("Push-up", 3, "AMRAP", 60), item("One-arm dumbbell row", 3, "10", 60), item("Kettlebell swing", 3, "15", 60)] };
  const plan: WorkoutPlan & { createdAt: number } = {
    id: randomUUID(), clientId: DEMO_IDS.marcus, name: "Strength foundation", startsOn: "2020-01-01", endsOn: null, createdAt: 0,
    days: { 1: { name: upper.name, templateId: upper.id, items: upper.items.map((i) => ({ ...i })) }, 3: { name: lower.name, templateId: lower.id, items: lower.items.map((i) => ({ ...i })) }, 5: { name: full.name, templateId: full.id, items: full.items.map((i) => ({ ...i })) } },
  };
  const home: WorkoutTemplate[] = HOME_TEMPLATES.map(([name, description, items]) => ({ id: randomUUID(), name, description, items: items.map(([n, sets, reps, rest]) => item(n, sets, reps, rest)) }));
  return { exercises, templates: [upper, lower, full, ...home], plans: [plan], logged: [] };
}
function demo(): DemoWorkouts {
  g.__bdWorkouts ??= seedDemo();
  return g.__bdWorkouts;
}

function demoWorkoutStore(): WorkoutStore {
  const d = demo();
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  return {
    async listExercises() { return [...d.exercises].sort(byName); },
    async addExercise(_by, e) {
      if (d.exercises.some((x) => x.name.toLowerCase() === e.name.toLowerCase())) throw new WorkoutUserError("That exercise is already in the library.");
      const id = randomUUID(); d.exercises.push({ id, ...e }); return id;
    },
    async listTemplates() { return [...d.templates].sort(byName).map((t) => ({ ...t, items: t.items.map((i) => ({ ...i })) })); },
    async saveTemplate(_by, t) {
      if (t.id) {
        const cur = d.templates.find((x) => x.id === t.id);
        if (!cur) throw new WorkoutUserError("That workout no longer exists.");
        Object.assign(cur, { name: t.name, description: t.description, items: t.items });
        return cur.id;
      }
      const id = randomUUID(); d.templates.push({ id, name: t.name, description: t.description, items: t.items }); return id;
    },
    async deleteTemplate(id) { d.templates = d.templates.filter((t) => t.id !== id); },
    async getPlan(clientId) {
      const p = d.plans.filter((x) => x.clientId === clientId).sort((a, b) => b.createdAt - a.createdAt)[0];
      if (!p) return null;
      const { createdAt: _c, ...plan } = p; void _c;
      return structuredClone(plan);
    },
    async savePlan(_by, plan) {
      d.plans = d.plans.filter((x) => x.clientId !== plan.clientId);
      const id = randomUUID(); d.plans.push({ ...structuredClone(plan), id, createdAt: Date.now() }); return id;
    },
    async deletePlan(clientId) { d.plans = d.plans.filter((x) => x.clientId !== clientId); },
    async listLogged(clientId, limit) {
      return d.logged.filter((w) => w.clientId === clientId).sort((a, b) => b.performedOn.localeCompare(a.performedOn)).slice(0, limit)
        .map(({ clientId: _c, ...w }) => { void _c; return structuredClone(w); });
    },
    async allSets(clientId) { return d.logged.filter((w) => w.clientId === clientId).flatMap((w) => w.sets); },
    async logWorkout(clientId, w) {
      const id = randomUUID();
      d.logged.push({ id, clientId, performedOn: w.performedOn, title: w.title, durationMinutes: w.durationMinutes, perceivedEffort: w.perceivedEffort, sets: w.sets });
      return id;
    },
  };
}

/* -------------------------------- supabase -------------------------------- */

type ExRow = { id: string; name: string; category: ExerciseCategory; equipment: string | null; instructions: string | null; video_url: string | null };
type TplRow = { id: string; name: string; description: string | null; structure: unknown };
type PlanRow = { id: string; client_id: string; name: string; starts_on: string; ends_on: string | null; schedule: unknown };
type LogRow = { exercise_id: string | null; set_number: number; reps: number | null; weight: number | string | null; weight_unit: string | null; is_personal_record: boolean };

const toLb = (w: number | string | null, unit: string | null) => (w === null ? null : unit === "kg" ? Math.round(Number(w) * 22.0462) / 10 : Number(w));
const asItems = (v: unknown): WorkoutItem[] => (Array.isArray(v) ? (v as WorkoutItem[]) : []);
const asDays = (v: unknown): WorkoutPlan["days"] => {
  const days = (v && typeof v === "object" && "days" in v ? (v as { days: unknown }).days : null) as Record<string, PlannedWorkout> | null;
  const out: WorkoutPlan["days"] = {};
  for (const [k, w] of Object.entries(days ?? {})) if (/^[0-6]$/.test(k) && w && Array.isArray(w.items)) out[Number(k)] = w;
  return out;
};
const asDated = (v: unknown): Record<string, PlannedWorkout> => {
  const d = (v && typeof v === "object" && "dated" in v ? (v as { dated: unknown }).dated : null) as Record<string, PlannedWorkout> | null;
  const out: Record<string, PlannedWorkout> = {};
  for (const [k, w] of Object.entries(d ?? {})) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && w && Array.isArray(w.items)) out[k] = w;
  return out;
};

async function supabaseWorkoutStore(): Promise<WorkoutStore> {
  const sb = await createSupabaseServerClient();
  const check = <T>(r: { data: T; error: { message: string; code?: string } | null }, what: string): T => {
    if (r.error) throw new Error(`workout store: ${what} failed`); // never include row data
    return r.data;
  };
  const one = <T>(r: { data: T; error: { message: string } | null }, what: string): NonNullable<T> => {
    const d = check(r, what);
    if (d === null || d === undefined) throw new Error(`workout store: ${what} returned nothing`);
    return d as NonNullable<T>;
  };
  return {
    async listExercises() {
      const rows = check(await sb.from("exercises").select("id, name, category, equipment, instructions, video_url").is("owner_client_id", null).order("name"), "list exercises") ?? [];
      return (rows as ExRow[]).map((r) => ({ id: r.id, name: r.name, category: r.category, equipment: r.equipment, instructions: r.instructions, videoUrl: r.video_url }));
    },
    async addExercise(by, e) {
      const dup = check(await sb.from("exercises").select("id").is("owner_client_id", null).ilike("name", e.name.replace(/[%_\\]/g, (c) => `\\${c}`)), "check exercise") ?? [];
      if (dup.length) throw new WorkoutUserError("That exercise is already in the library.");
      const r = one(await sb.from("exercises").insert({ name: e.name, category: e.category, equipment: e.equipment, instructions: e.instructions, video_url: e.videoUrl, created_by: by }).select("id").single(), "add exercise");
      return r.id;
    },
    async listTemplates() {
      const rows = check(await sb.from("workout_templates").select("id, name, description, structure").order("name"), "list templates") ?? [];
      return (rows as TplRow[]).map((r) => ({ id: r.id, name: r.name, description: r.description, items: asItems(r.structure) }));
    },
    async saveTemplate(by, t) {
      const row = { name: t.name, description: t.description, structure: t.items };
      if (t.id) {
        const r = check(await sb.from("workout_templates").update(row).eq("id", t.id).select("id"), "update template");
        if (!r?.length) throw new WorkoutUserError("That workout no longer exists.");
        return t.id;
      }
      return one(await sb.from("workout_templates").insert({ ...row, created_by: by }).select("id").single(), "add template").id;
    },
    async deleteTemplate(id) { check(await sb.from("workout_templates").delete().eq("id", id), "delete template"); },
    async getPlan(clientId) {
      const r = check(await sb.from("workout_plans").select("id, client_id, name, starts_on, ends_on, schedule").eq("client_id", clientId).order("created_at", { ascending: false }).limit(1).maybeSingle(), "get plan") as PlanRow | null;
      return r ? { id: r.id, clientId: r.client_id, name: r.name, startsOn: r.starts_on, endsOn: r.ends_on, days: asDays(r.schedule), dated: asDated(r.schedule) } : null;
    },
    async savePlan(by, plan) {
      const row = { client_id: plan.clientId, name: plan.name, starts_on: plan.startsOn, ends_on: plan.endsOn, schedule: { days: plan.days, dated: plan.dated ?? {} } };
      const cur = check(await sb.from("workout_plans").select("id").eq("client_id", plan.clientId).order("created_at", { ascending: false }).limit(1).maybeSingle(), "find plan");
      if (cur) { check(await sb.from("workout_plans").update(row).eq("id", cur.id), "update plan"); return cur.id; }
      return one(await sb.from("workout_plans").insert({ ...row, created_by: by }).select("id").single(), "add plan").id;
    },
    async deletePlan(clientId) { check(await sb.from("workout_plans").delete().eq("client_id", clientId), "delete plan"); },
    async listLogged(clientId, limit) {
      const sessions = check(await sb.from("workout_sessions").select("id, performed_on, title, kind, duration_minutes, perceived_effort")
        .eq("client_id", clientId).order("performed_on", { ascending: false }).order("created_at", { ascending: false }).limit(limit), "list workouts") ?? [];
      if (!sessions.length) return [];
      const logs = check(await sb.from("workout_exercise_logs").select("workout_session_id, exercise_id, set_number, reps, weight, weight_unit, is_personal_record")
        .in("workout_session_id", sessions.map((s) => s.id)).order("set_number"), "list sets") ?? [];
      return sessions.map((s) => ({
        id: s.id, performedOn: s.performed_on, title: s.title ?? (s.kind === "strength" ? "Strength training" : "Workout"),
        durationMinutes: s.duration_minutes, perceivedEffort: s.perceived_effort,
        sets: (logs as (LogRow & { workout_session_id: string })[]).filter((l) => l.workout_session_id === s.id && l.exercise_id)
          .map((l) => ({ exerciseId: l.exercise_id!, setNumber: l.set_number, reps: l.reps, weightLb: toLb(l.weight, l.weight_unit), isPersonalRecord: l.is_personal_record })),
      }));
    },
    async allSets(clientId) {
      const rows = check(await sb.from("workout_exercise_logs").select("exercise_id, reps, weight, weight_unit").eq("client_id", clientId).not("exercise_id", "is", null), "all sets") ?? [];
      return (rows as Pick<LogRow, "exercise_id" | "reps" | "weight" | "weight_unit">[]).map((r) => ({ exerciseId: r.exercise_id!, reps: r.reps, weightLb: toLb(r.weight, r.weight_unit) }));
    },
    async logWorkout(clientId, w) {
      const s = one(await sb.from("workout_sessions").insert({
        client_id: clientId, plan_id: w.planId, performed_on: w.performedOn, scheduled_date: w.performedOn, kind: "strength",
        title: w.title, duration_minutes: w.durationMinutes, perceived_effort: w.perceivedEffort,
      }).select("id").single(), "log workout");
      if (w.sets.length) {
        const ins = await sb.from("workout_exercise_logs").insert(w.sets.map((x) => ({
          workout_session_id: s.id, client_id: clientId, exercise_id: x.exerciseId, set_number: x.setNumber,
          reps: x.reps, weight: x.weightLb, weight_unit: x.weightLb === null ? null : "lb", is_personal_record: x.isPersonalRecord,
        })));
        if (ins.error) { await sb.from("workout_sessions").delete().eq("id", s.id); throw new Error("workout store: log sets failed"); }
      }
      return s.id;
    },
  };
}
