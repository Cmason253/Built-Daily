import { describe, expect, it } from "vitest";
import {
  assignPlanSchema, buildPlan, CALORIE_MAX, CALORIE_MIN, FOODS, formatPortion, macroTargets, NUTRITION_TEMPLATES, nutritionStats,
} from "@/lib/domain/nutrition";

describe("nutrition planner", () => {
  it("turns calories into gram targets", () => {
    expect(macroTargets(2000, { protein: 30, carbs: 40, fat: 30 })).toEqual({ kcal: 2000, protein: 150, carbs: 200, fat: 67 });
  });

  it("every template uses known foods and a split that sums to 100", () => {
    for (const t of NUTRITION_TEMPLATES) {
      expect(t.split.protein + t.split.carbs + t.split.fat).toBe(100);
      for (const m of t.meals) for (const l of m.items) expect(FOODS[l.food], `${t.key}:${l.food}`).toBeDefined();
    }
  });

  it("lands within 3% of calories and close on macros across realistic targets", () => {
    for (const t of NUTRITION_TEMPLATES) {
      for (const cal of [1600, 2000, 2500, 3200]) {
        const p = buildPlan(t.key, cal);
        expect(Math.abs(p.totals.kcal - cal) / cal, `${t.key} ${cal}`).toBeLessThan(0.03);
        expect(Math.abs(p.totals.protein - p.targets.protein) / p.targets.protein, `${t.key} ${cal} protein`).toBeLessThan(0.06);
        expect(Math.abs(p.totals.carbs - p.targets.carbs) / p.targets.carbs, `${t.key} ${cal} carbs`).toBeLessThan(0.06);
        expect(Math.abs(p.totals.fat - p.targets.fat) / p.targets.fat, `${t.key} ${cal} fat`).toBeLessThan(0.08);
      }
    }
  });

  it("rounds portions to measurable amounts and respects minimums", () => {
    for (const t of NUTRITION_TEMPLATES) {
      const p = buildPlan(t.key, 1200);
      for (const m of p.meals) for (const i of m.items) {
        const food = FOODS[i.food];
        expect(i.amount).toBeGreaterThanOrEqual(food.min);
        expect(Math.abs(i.amount / food.step - Math.round(i.amount / food.step))).toBeLessThan(1e-6);
      }
    }
  });

  it("clamps calories to the safe range", () => {
    expect(buildPlan("balanced", 800).calories).toBe(CALORIE_MIN);
    expect(buildPlan("balanced", 9000).calories).toBe(CALORIE_MAX);
    expect(assignPlanSchema.safeParse({ clientId: crypto.randomUUID(), templateKey: "balanced", calories: 1000, waterGlasses: 8, notes: null }).success).toBe(false);
    expect(assignPlanSchema.safeParse({ clientId: crypto.randomUUID(), templateKey: "nope", calories: 2000, waterGlasses: 8, notes: null }).success).toBe(false);
  });

  it("flags allergens and vegetarian templates", () => {
    expect(buildPlan("plant-forward", 2000).vegetarian).toBe(true);
    expect(buildPlan("balanced", 2000).vegetarian).toBe(false);
    expect(buildPlan("balanced", 2000).allergens).toContain("fish");
  });

  it("formats portions people can measure", () => {
    expect(formatPortion(FOODS.chicken, 170)).toBe("170 g (6 oz)");
    expect(formatPortion(FOODS.rice, 237)).toBe("1½ cups (237 g)");
    expect(formatPortion(FOODS.egg, 2)).toBe("2 eggs");
    expect(formatPortion(FOODS.oliveoil, 0.5)).toBe("½ tbsp");
  });

  it("summarises check-in adherence", () => {
    const s = nutritionStats([
      { date: "2026-12-14", planRating: 4, proteinHit: true, waterGlasses: 8, produce: true },
      { date: "2026-12-15", planRating: 2, proteinHit: false, waterGlasses: 5, produce: true },
      { date: "2026-12-01", planRating: 5, proteinHit: true, waterGlasses: 10, produce: true },
    ], ["2026-12-14", "2026-12-15", "2026-12-16"], 8);
    expect(s).toEqual({ days: 3, logged: 2, avgRating: 3, proteinDays: 1, avgWater: 6.5, waterGoalDays: 1, produceDays: 2 });
  });
});
