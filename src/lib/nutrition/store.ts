import "server-only";
import { dataMode, getNow } from "../config/env";
import { DEMO_IDS } from "../demo/seed";
import { addDays, toDateKey } from "../domain/dates";
import { buildPlan, type Allergen, type Edits, type MealCheck, type NutritionCheckin, type NutritionPlan, type PlanMeal } from "../domain/nutrition";
import { createSupabaseServerClient } from "../supabase/server";

/**
 * Nutrition plans and daily nutrition check-ins (migration 30).
 * Supabase runs as the signed-in user, so RLS is the final word: a plan is read by the client and their
 * coach and written by the coach; check-ins are written by the client and read by their coach.
 * The demo store relies on the DAL/actions, which check access first.
 */
export interface NutritionStore {
  getPlan(clientId: string): Promise<NutritionPlan | null>;
  savePlan(byUserId: string, plan: Omit<NutritionPlan, "updatedAt">): Promise<void>;
  deletePlan(clientId: string): Promise<void>;
  /** Check-ins on or after `from`, newest first. */
  listCheckins(clientId: string, from: string): Promise<NutritionCheckin[]>;
  saveCheckin(clientId: string, c: NutritionCheckin): Promise<void>;
  /** The client's own swaps plus the re-built meals; targets are untouched. */
  saveClientSwaps(clientId: string, u: Pick<NutritionPlan, "clientSwaps" | "meals" | "allergens">): Promise<void>;
  /** The client's own meal times (migration 35). */
  saveClientMealTimes(clientId: string, times: (string | null)[]): Promise<void>;
  /** Meal check-offs on or after `from` (migration 34). */
  listMealChecks(clientId: string, from: string): Promise<MealCheck[]>;
  setMealCheck(clientId: string, date: string, mealIndex: number, done: boolean): Promise<void>;
}

export async function getNutritionStore(): Promise<NutritionStore> {
  return dataMode() === "supabase" ? supabaseNutritionStore() : demoNutritionStore();
}

/* ---------------------------------- demo ---------------------------------- */

interface DemoNutrition { plans: Map<string, NutritionPlan>; checkins: Map<string, NutritionCheckin[]>; checks: { clientId: string; date: string; mealIndex: number }[] }
const g = globalThis as unknown as { __bdNutrition?: DemoNutrition };

function seedDemo(): DemoNutrition {
  const built = buildPlan("balanced", 2400);
  const plan: NutritionPlan = {
    clientId: DEMO_IDS.marcus, templateKey: built.templateKey, name: built.name, calories: built.calories, targets: built.targets,
    waterGlasses: 10, meals: built.meals, allergens: built.allergens, swaps: built.swaps, clientSwaps: {}, edits: {}, notes: "Swap salmon for chicken any night you like.", mealTimes: [], clientMealTimes: [], updatedAt: new Date(0).toISOString(),
  };
  const today = toDateKey(getNow(), "America/Los_Angeles");
  const ratings = [4, 5, 3, 4, 2, 4];
  const checkins = ratings.map((r, i) => ({ date: addDays(today, -(i + 1)), planRating: r, proteinHit: r >= 4, waterGlasses: 6 + r, produce: r >= 3 }));
  return { plans: new Map([[plan.clientId, plan]]), checkins: new Map([[DEMO_IDS.marcus, checkins]]), checks: [] };
}
function demo(): DemoNutrition {
  g.__bdNutrition ??= seedDemo();
  g.__bdNutrition.checks ??= [];
  return g.__bdNutrition;
}

function demoNutritionStore(): NutritionStore {
  const d = demo();
  return {
    async getPlan(clientId) { const p = d.plans.get(clientId); return p ? structuredClone(p) : null; },
    async savePlan(_by, plan) { d.plans.set(plan.clientId, { ...structuredClone(plan), updatedAt: getNow().toISOString() }); },
    async deletePlan(clientId) { d.plans.delete(clientId); },
    async saveClientSwaps(clientId, u) {
      const p = d.plans.get(clientId);
      if (p) d.plans.set(clientId, { ...p, ...structuredClone(u), updatedAt: getNow().toISOString() });
    },
    async saveClientMealTimes(clientId, times) {
      const p = d.plans.get(clientId);
      if (!p) throw new Error("nutrition store: save meal times matched nothing");
      d.plans.set(clientId, { ...p, clientMealTimes: [...times], updatedAt: getNow().toISOString() });
    },
    async listCheckins(clientId, from) {
      return (d.checkins.get(clientId) ?? []).filter((c) => c.date >= from).sort((a, b) => b.date.localeCompare(a.date)).map((c) => ({ ...c }));
    },
    async saveCheckin(clientId, c) {
      const list = (d.checkins.get(clientId) ?? []).filter((x) => x.date !== c.date);
      d.checkins.set(clientId, [...list, { ...c }]);
    },
    async listMealChecks(clientId, from) {
      return d.checks.filter((c) => c.clientId === clientId && c.date >= from).map(({ date, mealIndex }) => ({ date, mealIndex }));
    },
    async setMealCheck(clientId, date, mealIndex, done) {
      d.checks = d.checks.filter((c) => !(c.clientId === clientId && c.date === date && c.mealIndex === mealIndex));
      if (done) d.checks.push({ clientId, date, mealIndex });
    },
  };
}

/* -------------------------------- supabase -------------------------------- */

type PlanRow = {
  client_id: string; template_key: string; name: string; calories: number; protein_g: number; carbs_g: number; fat_g: number;
  water_glasses: number; meals: unknown; allergens: string[] | null; swaps: unknown; client_swaps: unknown; notes: string | null; updated_at: string;
  /** Migration 33; absent until it's applied. */
  meal_times?: unknown;
  client_meal_times?: unknown;
  /** Migration 44. */
  edits?: unknown;
};
const asTimes = (v: unknown): (string | null)[] => (Array.isArray(v) ? v.map((t) => (typeof t === "string" ? t : null)) : []);
const asSwaps = (v: unknown): Record<string, string> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, string>) : {});
type CheckinRow = { checkin_date: string; plan_rating: number; protein_hit: boolean; water_glasses: number; produce: boolean };

async function supabaseNutritionStore(): Promise<NutritionStore> {
  const sb = await createSupabaseServerClient();
  const check = <T>(r: { data: T; error: { message: string } | null }, what: string): T => {
    if (r.error) throw new Error(`nutrition store: ${what} failed`); // never include row data
    return r.data;
  };
  return {
    async getPlan(clientId) {
      const r = check(await sb.from("nutrition_plans").select("*").eq("client_id", clientId).maybeSingle(), "get plan") as PlanRow | null;
      if (!r) return null;
      return {
        clientId: r.client_id, templateKey: r.template_key, name: r.name, calories: r.calories,
        targets: { kcal: r.calories, protein: r.protein_g, carbs: r.carbs_g, fat: r.fat_g },
        waterGlasses: r.water_glasses, meals: Array.isArray(r.meals) ? (r.meals as PlanMeal[]) : [],
        allergens: (r.allergens ?? []) as Allergen[], notes: r.notes,
        swaps: asSwaps(r.swaps), clientSwaps: asSwaps(r.client_swaps), updatedAt: r.updated_at,
        edits: (r.edits && typeof r.edits === "object" && !Array.isArray(r.edits) ? r.edits : {}) as Edits,
        mealTimes: asTimes(r.meal_times),
        clientMealTimes: asTimes(r.client_meal_times),
      };
    },
    async savePlan(by, p) {
      const row = {
        client_id: p.clientId, template_key: p.templateKey, name: p.name, calories: p.calories,
        protein_g: p.targets.protein, carbs_g: p.targets.carbs, fat_g: p.targets.fat, water_glasses: p.waterGlasses,
        meals: p.meals, allergens: p.allergens, swaps: p.swaps, client_swaps: p.clientSwaps, notes: p.notes, created_by: by,
        meal_times: p.mealTimes, client_meal_times: p.clientMealTimes, edits: p.edits,
      };
      let r = await sb.from("nutrition_plans").upsert(row, { onConflict: "client_id" });
      // Before migration 33 is applied the column doesn't exist: save without times (defaults apply).
      if (r.error && /meal_times/.test(r.error.message)) {
        const { meal_times: _unused, client_meal_times: _unused2, ...rest } = row;
        void _unused; void _unused2;
        r = await sb.from("nutrition_plans").upsert(rest, { onConflict: "client_id" });
      }
      check(r, "save plan");
    },
    async deletePlan(clientId) { check(await sb.from("nutrition_plans").delete().eq("client_id", clientId), "delete plan"); },
    async saveClientSwaps(clientId, u) {
      const r = check(await sb.from("nutrition_plans").update({ client_swaps: u.clientSwaps, meals: u.meals, allergens: u.allergens }).eq("client_id", clientId).select("client_id"), "save swaps");
      if (!r?.length) throw new Error("nutrition store: save swaps matched nothing");
    },
    async saveClientMealTimes(clientId, times) {
      const r = check(await sb.from("nutrition_plans").update({ client_meal_times: times }).eq("client_id", clientId).select("client_id"), "save meal times");
      if (!r?.length) throw new Error("nutrition store: save meal times matched nothing");
    },
    async listCheckins(clientId, from) {
      const rows = check(await sb.from("nutrition_checkins").select("checkin_date, plan_rating, protein_hit, water_glasses, produce")
        .eq("client_id", clientId).gte("checkin_date", from).order("checkin_date", { ascending: false }), "list check-ins") ?? [];
      return (rows as CheckinRow[]).map((r) => ({ date: r.checkin_date, planRating: r.plan_rating, proteinHit: r.protein_hit, waterGlasses: r.water_glasses, produce: r.produce }));
    },
    async listMealChecks(clientId, from) {
      const rows = check(await sb.from("nutrition_meal_checks").select("check_date, meal_index").eq("client_id", clientId).gte("check_date", from), "list meal checks") ?? [];
      return (rows as { check_date: string; meal_index: number }[]).map((r) => ({ date: r.check_date, mealIndex: r.meal_index }));
    },
    async setMealCheck(clientId, date, mealIndex, done) {
      if (done) check(await sb.from("nutrition_meal_checks").upsert({ client_id: clientId, check_date: date, meal_index: mealIndex }, { onConflict: "client_id,check_date,meal_index", ignoreDuplicates: true }), "tick meal");
      else check(await sb.from("nutrition_meal_checks").delete().eq("client_id", clientId).eq("check_date", date).eq("meal_index", mealIndex), "untick meal");
    },
    async saveCheckin(clientId, c) {
      check(await sb.from("nutrition_checkins").upsert({
        client_id: clientId, checkin_date: c.date, plan_rating: c.planRating, protein_hit: c.proteinHit, water_glasses: c.waterGlasses, produce: c.produce,
      }, { onConflict: "client_id,checkin_date" }), "save check-in");
    },
  };
}
