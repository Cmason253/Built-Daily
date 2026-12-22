import "server-only";
import type { Viewer } from "../auth/viewer";
import { requireStaff } from "../auth/viewer";
import { getNow } from "../config/env";
import { toDateKey } from "../domain/dates";
import { lastTime, workoutForDay, type Exercise, type LoggedWorkout, type PlannedWorkout, type SetLog, type WorkoutPlan, type WorkoutTemplate } from "../domain/workouts";
import { getRepository } from "../repo";
import { getWorkoutStore } from "../workouts/store";
import { AccessDeniedError, canCoachClient, canViewClient } from "./access";

export interface WorkoutLibraryView {
  exercises: Exercise[];
  templates: WorkoutTemplate[];
}

/** Staff only: the shared exercise library and workout templates. */
export async function loadWorkoutLibrary(): Promise<WorkoutLibraryView> {
  await requireStaff();
  const store = await getWorkoutStore();
  const [exercises, templates] = await Promise.all([store.listExercises(), store.listTemplates()]);
  return { exercises, templates };
}

export interface ClientWorkoutsView {
  isCoach: boolean;
  today: string;
  plan: WorkoutPlan | null;
  todays: PlannedWorkout | null;
  /** Already logged a workout today? */
  loggedToday: boolean;
  recent: LoggedWorkout[];
  /** Exercise id → name, for showing logged sets. */
  names: Record<string, string>;
  /** Exercise id → the sets from the last time it was done. */
  last: Record<string, { on: string; sets: SetLog[] }>;
  /** Coach only: templates and library to build the plan from. */
  templates: WorkoutTemplate[];
  exercises: Exercise[];
  /** Exercise id → how-to details from the library (shown with the animated demo). */
  info: Record<string, { instructions: string | null; videoUrl: string | null }>;
}

/** The client themself or their coach; anyone else gets "not found". */
export async function loadClientWorkouts(viewer: Viewer, clientId: string): Promise<ClientWorkoutsView> {
  const repo = await getRepository();
  if (!(await canViewClient(viewer, clientId, repo))) throw new AccessDeniedError();
  const profile = await repo.getProfile(clientId);
  if (!profile) throw new AccessDeniedError();
  const isCoach = viewer.id !== clientId && (await canCoachClient(viewer, clientId, repo));
  const store = await getWorkoutStore();
  const today = toDateKey(getNow(), profile.timezone);
  const [plan, recent, exercises, templates] = await Promise.all([
    store.getPlan(clientId), store.listLogged(clientId, 30), store.listExercises(), isCoach ? store.listTemplates() : Promise.resolve([]),
  ]);
  const names: Record<string, string> = Object.fromEntries(exercises.map((e) => [e.id, e.name]));
  for (const d of Object.values(plan?.days ?? {})) for (const i of d?.items ?? []) names[i.exerciseId] ??= i.name;
  return {
    isCoach, today, plan, todays: workoutForDay(plan, today), loggedToday: recent.some((w) => w.performedOn === today && w.sets.length > 0),
    recent: recent.slice(0, 10), names, last: Object.fromEntries(lastTime(recent)), templates, exercises: isCoach ? exercises : [],
    info: Object.fromEntries(exercises.map((e) => [e.id, { instructions: e.instructions, videoUrl: e.videoUrl }])),
  };
}

/** Link from a workout commitment to today's planned workout: null = plan has nothing today, undefined = no plan. */
export function todaysWorkoutLink(view: ClientWorkoutsView, href: string): { name: string; exercises: number; href: string } | null | undefined {
  if (!view.plan) return undefined;
  return view.todays ? { name: view.todays.name, exercises: view.todays.items.length, href } : null;
}
