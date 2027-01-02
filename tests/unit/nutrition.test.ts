import { describe, expect, it } from "vitest";
import {
  assignPlanSchema, buildPlan, defaultMealTime, mealSchedule, clientMealTimeSchema, keepClientMealTimes, mealCheckSchema, mealStats, suggestedPlanRating, CALORIE_MAX, CALORIE_MIN, FOODS, formatPortion, getTemplate, macroTargets, NUTRITION_TEMPLATES, nutritionStats,
  onTarget, slotKey, SWAP_GROUPS, swapOptions, validSwaps,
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

  it("swaps a food inside its group and keeps the day on target", () => {
    const t = getTemplate("balanced")!;
    const dinnerProtein = slotKey(3, 0); // salmon
    expect(t.meals[3].items[0].food).toBe("salmon");
    const p = buildPlan("balanced", 2400, { [dinnerProtein]: "chicken" });
    const item = p.meals[3].items[0];
    expect(item).toMatchObject({ food: "chicken", original: "salmon", slot: dinnerProtein });
    expect(p.swaps).toEqual({ [dinnerProtein]: "chicken" });
    expect(p.meals.flatMap((m) => m.items).filter((i) => i.original)).toHaveLength(1);
    expect(p.allergens).not.toContain("fish");
    expect(Math.abs(p.totals.kcal - 2400) / 2400).toBeLessThan(0.03);
    expect(Math.abs(p.totals.protein - p.targets.protein)).toBeLessThanOrEqual(8);
  });

  it("drops swaps outside the slot's group, unknown foods, unknown slots and no-op swaps", () => {
    const t = getTemplate("balanced")!;
    expect(validSwaps(t, { "3.0": "rice", "3.1": "bogus", "9.9": "chicken", "1.0": "chicken", "0.2": "quinoa" })).toEqual({ "0.2": "quinoa" });
  });

  it("every single swap in every template stays within 4% of calories", () => {
    for (const t of NUTRITION_TEMPLATES) t.meals.forEach((m, mi) => m.items.forEach((l, ii) => {
      for (const food of SWAP_GROUPS[l.role]) {
        const p = buildPlan(t.key, 2200, { [slotKey(mi, ii)]: food });
        expect(Math.abs(p.totals.kcal - 2200) / 2200, `${t.key} ${l.food}->${food}`).toBeLessThan(0.04);
      }
    }));
  });

  it("a meat swap makes the vegetarian template non-vegetarian", () => {
    expect(buildPlan("plant-forward", 2000, { "1.0": "chicken" }).vegetarian).toBe(false);
  });

  it("lists swap options with the portion each would get and whether the day stays on target", () => {
    const opts = swapOptions("balanced", 2400, { "3.0": "chicken" }, "3.0");
    expect(opts.find((o) => o.food === "chicken")).toMatchObject({ current: true, original: false });
    expect(opts.find((o) => o.food === "salmon")).toMatchObject({ current: false, original: true });
    expect(opts.find((o) => o.food === "sirloin")?.display).toMatch(/ g \(\d/);
    for (const o of opts.filter((x) => x.onTarget)) expect(onTarget(buildPlan("balanced", 2400, { "3.0": o.food }))).toBe(true);
    expect(swapOptions("balanced", 2400, {}, "9.9")).toEqual([]);
  });

  it("flags a swap that pushes the day off target", () => {
    const off = NUTRITION_TEMPLATES.flatMap((t) => t.meals.flatMap((m, mi) => m.items.flatMap((_, ii) => swapOptions(t.key, 1400, {}, slotKey(mi, ii))))).filter((o) => !o.onTarget);
    expect(off.length).toBeGreaterThan(0); // some low-calorie swaps can't fit, and clients never see them
  });
});

describe("meal times", () => {
  it("defaults by meal name, with snacks before or after lunch", () => {
    const meals = [{ name: "Breakfast" }, { name: "Snack" }, { name: "Lunch" }, { name: "Snack" }, { name: "Dinner" }];
    expect(meals.map((m, i) => defaultMealTime(m.name, i, meals))).toEqual(["07:30", "10:00", "12:00", "15:00", "18:00"]);
    expect(defaultMealTime("Pre-workout", 3, meals)).toBe("16:30");
    expect(defaultMealTime("Evening", 5, meals)).toBe("20:00");
  });
  it("uses the mentor's times, falls back to defaults, and sorts by time", () => {
    const built = buildPlan("balanced", 2400);
    const times = built.meals.map(() => null as string | null);
    times[built.meals.findIndex((m) => m.name === "Dinner")] = "06:15"; // odd but allowed: shows first
    times[0] = "bad";
    const s = mealSchedule({ meals: built.meals, mealTimes: times });
    expect(s[0]).toMatchObject({ name: "Dinner", time: "06:15", custom: true });
    expect(s.find((m) => m.index === 0)).toMatchObject({ custom: false, time: defaultMealTime(built.meals[0].name, 0, built.meals) });
    expect(s.map((m) => m.time)).toEqual([...s.map((m) => m.time)].sort());
  });
  it("accepts HH:MM or null meal times, at most eight", () => {
    const base = { clientId: "00000000-0000-4000-8000-000000000101", templateKey: "balanced", calories: 2000, waterGlasses: 8, notes: null };
    expect(assignPlanSchema.safeParse({ ...base, mealTimes: ["07:00", null] }).success).toBe(true);
    expect(assignPlanSchema.parse(base).mealTimes).toEqual([]);
    expect(assignPlanSchema.safeParse({ ...base, mealTimes: ["7am"] }).success).toBe(false);
    expect(assignPlanSchema.safeParse({ ...base, mealTimes: Array(9).fill(null) }).success).toBe(false);
  });
});

describe("meal check-offs", () => {
  it("counts ticked meals today and across the week, ignoring meals no longer in the plan", () => {
    const dates = ["2026-12-20", "2026-12-21", "2026-12-22"];
    const checks = [{ date: "2026-12-22", mealIndex: 0 }, { date: "2026-12-22", mealIndex: 1 }, { date: "2026-12-21", mealIndex: 3 }, { date: "2026-12-21", mealIndex: 5 }];
    expect(mealStats(checks, dates, 4, "2026-12-22")).toEqual({ today: 2, done: 3, possible: 12, pct: 25 });
    expect(mealStats([], dates, 0, "2026-12-22").pct).toBeNull();
  });
  it("suggests a rating from meals ticked, or nothing when none were", () => {
    expect(suggestedPlanRating(0, 4)).toBeNull();
    expect(suggestedPlanRating(4, 4)).toBe(5);
    expect(suggestedPlanRating(2, 4)).toBe(3);
    expect(suggestedPlanRating(1, 5)).toBe(2);
  });
  it("only accepts a meal index from 0 to 7", () => {
    expect(mealCheckSchema.safeParse({ mealIndex: 8, done: true }).success).toBe(false);
  });
});

describe("client meal times", () => {
  const built = buildPlan("balanced", 2400);
  const lunch = built.meals.findIndex((m) => m.name === "Lunch");
  it("uses the client's time over the plan's, and says it moved", () => {
    const clientMealTimes: (string | null)[] = [];
    clientMealTimes[lunch] = "13:30";
    const s = mealSchedule({ meals: built.meals, mealTimes: [], clientMealTimes });
    const l = s.find((m) => m.index === lunch)!;
    expect(l).toMatchObject({ time: "13:30", planTime: "12:00", moved: true });
    expect(s.filter((m) => m.moved)).toHaveLength(1);
  });
  it("isn't 'moved' when the client's time matches the plan, or is invalid", () => {
    const t: (string | null)[] = [];
    t[lunch] = "12:00"; t[0] = "noon";
    expect(mealSchedule({ meals: built.meals, mealTimes: [], clientMealTimes: t }).some((m) => m.moved)).toBe(false);
  });
  it("keeps the client's times on a re-save only while the meals are the same", () => {
    const prev = { meals: built.meals, clientMealTimes: [null, "13:30"] };
    expect(keepClientMealTimes(prev, built.meals).slice(0, 2)).toEqual([null, "13:30"]);
    expect(keepClientMealTimes(prev, buildPlan("busy-day", 1800).meals.slice(0, 2))).toEqual([]);
    expect(keepClientMealTimes(null, built.meals)).toEqual([]);
  });
  it("accepts a time or null to reset", () => {
    expect(clientMealTimeSchema.safeParse({ mealIndex: 1, time: null }).success).toBe(true);
    expect(clientMealTimeSchema.safeParse({ mealIndex: 1, time: "1:30pm" }).success).toBe(false);
  });
});

describe("English muffin", () => {
  it("is a carb swap with its own portion words", async () => {
    const { FOODS, SWAP_GROUPS, formatPortion } = await import("@/lib/domain/nutrition");
    expect(FOODS.englishmuffin.macro).toEqual({ kcal: 134, protein: 4.4, carbs: 26.2, fat: 1 });
    expect(SWAP_GROUPS.carb).toContain("englishmuffin");
    expect(formatPortion(FOODS.englishmuffin, 1)).toContain("muffin");
    expect(formatPortion(FOODS.englishmuffin, 2)).toContain("muffins");
  });
});

describe("hand edits", () => {
  const key = NUTRITION_TEMPLATES[0].key;
  const base = buildPlan(key, 2200);
  const first = base.meals[0].items[0];
  it("locks a set amount and re-balances the rest toward the target", () => {
    const p = buildPlan(key, 2200, {}, { [first.slot!]: { food: first.food, amount: first.amount + FOODS[first.food].step * 2 } });
    const it0 = p.meals[0].items.find((i) => i.slot === first.slot)!;
    expect(it0.amount).toBe(first.amount + FOODS[first.food].step * 2);
    expect(it0.edited).toBe(true);
    expect(Math.abs(p.totals.kcal - p.targets.kcal)).toBeLessThanOrEqual(p.targets.kcal * 0.05);
    expect(p.edits[first.slot!]).toBeDefined();
  });
  it("removes a line and keeps the day close to target", () => {
    const p = buildPlan(key, 2200, {}, { [first.slot!]: { food: first.food, removed: true } });
    expect(p.meals[0].items.some((i) => i.slot === first.slot)).toBe(false);
    expect(p.edits[first.slot!]).toEqual({ food: first.food, removed: true });
    expect(Math.abs(p.totals.kcal - p.targets.kcal)).toBeLessThanOrEqual(p.targets.kcal * 0.08);
  });
  it("drops an edit once that slot is swapped to another food, and ignores bad amounts", () => {
    const other = swapOptions(key, 2200, {}, first.slot!).find((o) => !o.current)!;
    const p = buildPlan(key, 2200, { [first.slot!]: other.food }, { [first.slot!]: { food: first.food, removed: true } });
    expect(p.meals[0].items.some((i) => i.slot === first.slot)).toBe(true);
    expect(p.edits).toEqual({});
    expect(buildPlan(key, 2200, {}, { [first.slot!]: { food: first.food, amount: 99999 } }).edits).toEqual({});
  });
});

