import "server-only";
import type { Viewer } from "../auth/viewer";
import { getNow } from "../config/env";
import { addDays, dateRange, toDateKey } from "../domain/dates";
import { mealStats, nutritionStats, type NutritionCheckin, type NutritionPlan, type NutritionStats } from "../domain/nutrition";
import { getNutritionStore } from "../nutrition/store";
import { getRepository } from "../repo";
import { AccessDeniedError, canCoachClient, canViewClient } from "./access";

export interface ClientNutritionView {
  isCoach: boolean;
  today: string;
  plan: NutritionPlan | null;
  todays: NutritionCheckin | null;
  /** Last 14 days of check-ins, newest first. */
  recent: NutritionCheckin[];
  week: NutritionStats;
  /** The 7 days ending today, oldest first. */
  weekDates: string[];
  /** Meal indexes ticked today. */
  mealsToday: number[];
  /** Every meal tick in the last 7 days, for looking back at a day. */
  mealChecks: { date: string; mealIndex: number }[];
  /** Meals ticked: today, and over the last 7 days. */
  meals: ReturnType<typeof mealStats>;
}

/** The client themself or their coach; anyone else gets "not found". */
export async function loadClientNutrition(viewer: Viewer, clientId: string): Promise<ClientNutritionView> {
  const repo = await getRepository();
  if (!(await canViewClient(viewer, clientId, repo))) throw new AccessDeniedError();
  const profile = await repo.getProfile(clientId);
  if (!profile) throw new AccessDeniedError();
  const isCoach = viewer.id !== clientId && (await canCoachClient(viewer, clientId, repo));
  const today = toDateKey(getNow(), profile.timezone);
  const store = await getNutritionStore();
  const [plan, recent, checks] = await Promise.all([store.getPlan(clientId), store.listCheckins(clientId, addDays(today, -13)), store.listMealChecks(clientId, addDays(today, -6))]);
  const weekDates = dateRange(addDays(today, -6), today);
  return {
    isCoach, today, plan, recent,
    todays: recent.find((c) => c.date === today) ?? null,
    week: nutritionStats(recent, weekDates, plan?.waterGlasses ?? 8),
    weekDates,
    mealsToday: checks.filter((c) => c.date === today).map((c) => c.mealIndex),
    mealChecks: checks.map((c) => ({ date: c.date, mealIndex: c.mealIndex })),
    meals: mealStats(checks, weekDates, plan?.meals.length ?? 0, today),
  };
}
