import "server-only";
import type { Viewer } from "../auth/viewer";
import { getNow } from "../config/env";
import { addDays, dateRange, toDateKey } from "../domain/dates";
import { nutritionStats, type NutritionCheckin, type NutritionPlan, type NutritionStats } from "../domain/nutrition";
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
  const [plan, recent] = await Promise.all([store.getPlan(clientId), store.listCheckins(clientId, addDays(today, -13))]);
  const weekDates = dateRange(addDays(today, -6), today);
  return {
    isCoach, today, plan, recent,
    todays: recent.find((c) => c.date === today) ?? null,
    week: nutritionStats(recent, weekDates, plan?.waterGlasses ?? 8),
    weekDates,
  };
}
