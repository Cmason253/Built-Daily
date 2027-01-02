import { z } from "zod";

/**
 * Nutrition planner. Pure: no I/O.
 *
 * A mentor enters a daily calorie target and picks a pre-made meal template. Each template has a
 * macro split (protein / carbs / fat as % of calories) and a base day of meals. buildPlan() turns
 * the calories into gram targets, then scales the template's protein foods, carb foods and fat foods
 * independently so the day lands on those grams, and rounds every portion to something a person
 * can actually measure. Vegetables and condiments stay fixed.
 *
 * Food values are standard USDA-style figures for the cooked/prepared food as listed. This is
 * general guidance, not medical nutrition therapy; the UI says so.
 */

export type Macro = { kcal: number; protein: number; carbs: number; fat: number };
export type FoodRole = "protein" | "carb" | "fat" | "fixed";
export type Allergen = "dairy" | "eggs" | "fish" | "shellfish" | "soy" | "tree nuts" | "peanuts" | "gluten" | "sesame";

export interface Food {
  id: string;
  name: string;
  /** Macros for one `per` of `unit`: per 100 g for gram foods, per 1 for counted foods. */
  per: number;
  unit: "g" | "egg" | "slice" | "scoop" | "tbsp" | "tortilla" | "muffin" | "medium" | "cup";
  macro: Macro;
  /** Rounding step for portions, in `unit`s. */
  step: number;
  /** Smallest sensible portion, in `unit`s. */
  min: number;
  /** Kitchen measure shown next to grams, e.g. 1 cup cooked rice ≈ 158 g. */
  household?: { label: string; grams: number };
  /** Show ounces next to grams (meat and fish). */
  oz?: boolean;
  allergens?: Allergen[];
  /** Plant-based: no meat, fish or shellfish. */
  vegetarian: boolean;
}

const f = (
  id: string, name: string, unit: Food["unit"], per: number, [kcal, protein, carbs, fat]: [number, number, number, number],
  step: number, min: number, extra: Partial<Pick<Food, "household" | "oz" | "allergens">> & { meat?: boolean } = {},
): Food => ({ id, name, unit, per, macro: { kcal, protein, carbs, fat }, step, min, household: extra.household, oz: extra.oz, allergens: extra.allergens, vegetarian: !extra.meat });

/** The food list templates draw from. Ids are stable: saved plans keep them. */
export const FOODS: Record<string, Food> = Object.fromEntries([
  // Protein
  f("chicken", "Chicken breast, cooked", "g", 100, [165, 31, 0, 3.6], 5, 60, { oz: true, meat: true }),
  f("turkey93", "Lean ground turkey (93%), cooked", "g", 100, [213, 27, 0, 11.6], 5, 60, { oz: true, meat: true }),
  f("beef93", "Lean ground beef (93%), cooked", "g", 100, [207, 27, 0, 11], 5, 60, { oz: true, meat: true }),
  f("salmon", "Salmon, cooked", "g", 100, [206, 22, 0, 12], 5, 60, { oz: true, meat: true, allergens: ["fish"] }),
  f("shrimp", "Shrimp, cooked", "g", 100, [99, 24, 0.2, 0.3], 5, 60, { oz: true, meat: true, allergens: ["shellfish"] }),
  f("egg", "Whole eggs, large", "egg", 1, [72, 6.3, 0.4, 4.8], 1, 1, { allergens: ["eggs"] }),
  f("eggwhite", "Liquid egg whites", "g", 100, [52, 11, 0.7, 0.2], 10, 60, { household: { label: "cup", grams: 243 }, allergens: ["eggs"] }),
  f("greekyog", "Greek yogurt, plain nonfat", "g", 100, [59, 10.2, 3.6, 0.4], 10, 100, { household: { label: "cup", grams: 227 }, allergens: ["dairy"] }),
  f("cottage", "Cottage cheese, 2%", "g", 100, [84, 11, 4.3, 2.3], 10, 100, { household: { label: "cup", grams: 226 }, allergens: ["dairy"] }),
  f("whey", "Whey protein", "scoop", 1, [120, 24, 3, 1.5], 0.5, 0.5, { allergens: ["dairy"] }),
  f("tuna", "Tuna, canned in water", "g", 100, [116, 26, 0, 0.8], 5, 60, { oz: true, meat: true, allergens: ["fish"] }),
  f("cod", "Cod or white fish, cooked", "g", 100, [105, 23, 0, 0.9], 5, 60, { oz: true, meat: true, allergens: ["fish"] }),
  f("sirloin", "Lean sirloin steak, cooked", "g", 100, [180, 30, 0, 6], 5, 60, { oz: true, meat: true }),
  f("pork", "Pork tenderloin, cooked", "g", 100, [143, 26, 0, 3.5], 5, 60, { oz: true, meat: true }),
  f("tofu", "Firm tofu", "g", 100, [145, 16, 3, 8.5], 10, 80, { allergens: ["soy"] }),
  f("tempeh", "Tempeh", "g", 100, [192, 20, 7.6, 10.8], 10, 60, { allergens: ["soy"] }),
  // Carbs
  f("oats", "Rolled oats, dry", "g", 100, [379, 13.2, 67.7, 6.5], 5, 30, { household: { label: "cup", grams: 81 }, allergens: ["gluten"] }),
  f("rice", "White rice, cooked", "g", 100, [130, 2.7, 28, 0.3], 10, 80, { household: { label: "cup", grams: 158 } }),
  f("brownrice", "Brown rice, cooked", "g", 100, [112, 2.6, 23, 0.9], 10, 80, { household: { label: "cup", grams: 195 } }),
  f("quinoa", "Quinoa, cooked", "g", 100, [120, 4.4, 21.3, 1.9], 10, 80, { household: { label: "cup", grams: 185 } }),
  f("pasta", "Whole wheat pasta, cooked", "g", 100, [149, 6, 30, 1.7], 10, 80, { household: { label: "cup", grams: 140 }, allergens: ["gluten"] }),
  f("sweetpotato", "Sweet potato, baked", "g", 100, [90, 2, 20.7, 0.2], 10, 80),
  f("potato", "Potato, baked", "g", 100, [93, 2.5, 21, 0.1], 10, 80),
  f("blackbeans", "Black beans, cooked", "g", 100, [132, 8.9, 23.7, 0.5], 10, 60, { household: { label: "cup", grams: 172 } }),
  f("lentils", "Lentils, cooked", "g", 100, [116, 9, 20, 0.4], 10, 60, { household: { label: "cup", grams: 198 } }),
  f("bread", "Whole wheat bread", "slice", 1, [80, 4, 14, 1], 1, 1, { allergens: ["gluten"] }),
  f("englishmuffin", "English muffin", "muffin", 1, [134, 4.4, 26.2, 1], 0.5, 0.5, { allergens: ["gluten"] }),
  f("tortilla", "Whole wheat tortilla (8 in)", "tortilla", 1, [130, 4, 22, 3], 1, 1, { allergens: ["gluten"] }),
  f("corntortilla", "Corn tortilla (6 in)", "tortilla", 1, [52, 1.4, 10.7, 0.7], 1, 1),
  f("banana", "Banana", "medium", 1, [105, 1.3, 27, 0.4], 0.5, 0.5),
  f("apple", "Apple", "medium", 1, [95, 0.5, 25, 0.3], 0.5, 0.5),
  f("berries", "Mixed berries", "g", 100, [50, 0.8, 12, 0.3], 10, 80, { household: { label: "cup", grams: 145 } }),
  // Fat
  f("oliveoil", "Olive oil", "tbsp", 1, [119, 0, 0, 13.5], 0.5, 0.5),
  f("avocado", "Avocado", "g", 100, [160, 2, 8.5, 14.7], 10, 30),
  f("almonds", "Almonds", "g", 100, [579, 21, 22, 50], 5, 10, { allergens: ["tree nuts"] }),
  f("walnuts", "Walnuts", "g", 100, [654, 15, 14, 65], 5, 10, { allergens: ["tree nuts"] }),
  f("pb", "Peanut butter", "tbsp", 1, [94, 3.6, 3.1, 8], 0.5, 0.5, { allergens: ["peanuts"] }),
  f("cheddar", "Cheddar cheese", "g", 100, [403, 23, 3.1, 33], 5, 15, { allergens: ["dairy"] }),
  f("chia", "Chia seeds", "g", 100, [486, 17, 42, 31], 5, 10),
  f("hummus", "Hummus", "g", 100, [166, 7.9, 14.3, 9.6], 10, 30, { allergens: ["sesame"] }),
  // Fixed
  f("broccoli", "Broccoli, cooked", "g", 100, [35, 2.4, 7.2, 0.4], 10, 50),
  f("greens", "Mixed salad greens", "g", 100, [20, 1.5, 3.5, 0.2], 10, 50),
  f("vegmix", "Mixed vegetables", "g", 100, [65, 2.9, 13, 0.2], 10, 50),
  f("greenbeans", "Green beans, cooked", "g", 100, [35, 1.9, 7.9, 0.3], 10, 50),
  f("asparagus", "Asparagus, cooked", "g", 100, [22, 2.4, 4.1, 0.2], 10, 50),
  f("spinach", "Spinach, cooked", "g", 100, [23, 3, 3.8, 0.3], 10, 50),
  f("salsa", "Salsa", "g", 100, [36, 1.5, 7, 0.2], 10, 30),
  f("almondmilk", "Unsweetened almond milk", "cup", 1, [30, 1, 1, 2.5], 0.5, 0.5, { allergens: ["tree nuts"] }),
].map((x) => [x.id, x]));

/** Which foods can stand in for which: a swap stays inside its group. */
export const SWAP_GROUPS: Record<FoodRole, string[]> = {
  protein: ["chicken", "turkey93", "beef93", "sirloin", "pork", "salmon", "cod", "tuna", "shrimp", "egg", "eggwhite", "greekyog", "cottage", "whey", "tofu", "tempeh"],
  carb: ["oats", "rice", "brownrice", "quinoa", "pasta", "sweetpotato", "potato", "blackbeans", "lentils", "bread", "englishmuffin", "tortilla", "corntortilla", "banana", "apple", "berries"],
  fat: ["oliveoil", "avocado", "almonds", "walnuts", "pb", "cheddar", "chia", "hummus"],
  fixed: ["broccoli", "greens", "vegmix", "greenbeans", "asparagus", "spinach"],
};

/** Slot id for one food line in a template: "<meal index>.<item index>". */
export const slotKey = (mealIndex: number, itemIndex: number) => `${mealIndex}.${itemIndex}`;
export type Swaps = Record<string, string>;

/**
 * Mentor's hand edits by slot: a set amount (locked; the other portions re-balance around it) or the
 * line removed. An edit belongs to the food it was made on: swap that slot and the edit falls away.
 */
export type Edits = Record<string, { food: string; amount?: number; removed?: boolean }>;

/** The slot's role in the template, or null if the slot doesn't exist. */
export function slotRole(t: NutritionTemplate, slot: string): FoodRole | null {
  const m = /^(\d+)\.(\d+)$/.exec(slot);
  const line = m ? t.meals[Number(m[1])]?.items[Number(m[2])] : undefined;
  return line?.role ?? null;
}

/** Only swaps into an existing slot, with a known food from the same group, that changes something. */
export function validSwaps(t: NutritionTemplate, swaps: Swaps): Swaps {
  const out: Swaps = {};
  for (const [slot, food] of Object.entries(swaps)) {
    const role = slotRole(t, slot);
    const m = /^(\d+)\.(\d+)$/.exec(slot)!;
    if (role && FOODS[food] && SWAP_GROUPS[role].includes(food) && t.meals[Number(m[1])].items[Number(m[2])].food !== food) out[slot] = food;
  }
  return out;
}

/** Starting portion for a swapped-in food: match the macro the slot is there for (calories for vegetables). */
function equivalentAmount(from: Food, to: Food, amount: number, role: FoodRole): number {
  const pick = (f: Food) => (role === "protein" ? f.macro.protein : role === "carb" ? f.macro.carbs : role === "fat" ? f.macro.fat : f.macro.kcal) / f.per;
  if (role === "fixed" && from.unit === "g" && to.unit === "g") return amount;
  const per = pick(to);
  const raw = per > 0 ? (amount * pick(from)) / per : to.min;
  return Math.max(to.min, Math.round(raw / to.step) * to.step);
}

export interface Split { protein: number; carbs: number; fat: number }
export interface TemplateLine { food: string; amount: number; role: FoodRole }
export interface MealTemplate { name: string; items: TemplateLine[] }

export interface NutritionTemplate {
  key: string;
  name: string;
  description: string;
  /** Percent of calories; sums to 100. */
  split: Split;
  tags: string[];
  meals: MealTemplate[];
}

const L = (food: string, amount: number, role: FoodRole): TemplateLine => ({ food, amount, role });

/** Pre-made templates, each written at about 2,000 kcal; buildPlan scales them to any target. */
export const NUTRITION_TEMPLATES: NutritionTemplate[] = [
  {
    key: "balanced", name: "Balanced Performance", description: "Steady energy for work, training and family. The default for most clients.",
    split: { protein: 30, carbs: 40, fat: 30 }, tags: ["Most clients"],
    meals: [
      { name: "Breakfast", items: [L("egg", 2, "protein"), L("eggwhite", 120, "protein"), L("oats", 50, "carb"), L("berries", 100, "carb")] },
      { name: "Lunch", items: [L("chicken", 140, "protein"), L("rice", 180, "carb"), L("broccoli", 150, "fixed"), L("oliveoil", 1, "fat")] },
      { name: "Snack", items: [L("greekyog", 200, "protein"), L("banana", 1, "carb"), L("almonds", 15, "fat")] },
      { name: "Dinner", items: [L("salmon", 140, "protein"), L("sweetpotato", 200, "carb"), L("greens", 100, "fixed"), L("avocado", 50, "fat")] },
    ],
  },
  {
    key: "high-protein", name: "High Protein Lean-Out", description: "Protein-forward to stay full and keep muscle while losing fat.",
    split: { protein: 40, carbs: 30, fat: 30 }, tags: ["Fat loss"],
    meals: [
      { name: "Breakfast", items: [L("egg", 2, "protein"), L("eggwhite", 200, "protein"), L("bread", 1, "carb"), L("berries", 100, "carb")] },
      { name: "Lunch", items: [L("chicken", 170, "protein"), L("brownrice", 150, "carb"), L("vegmix", 150, "fixed"), L("avocado", 50, "fat")] },
      { name: "Snack", items: [L("whey", 1, "protein"), L("apple", 1, "carb"), L("almonds", 20, "fat")] },
      { name: "Dinner", items: [L("turkey93", 170, "protein"), L("potato", 200, "carb"), L("broccoli", 150, "fixed"), L("oliveoil", 1, "fat")] },
    ],
  },
  {
    key: "lower-carb", name: "Lower Carb", description: "Fewer starches, more protein and healthy fats. Good for clients who feel better with fewer carbs.",
    split: { protein: 35, carbs: 25, fat: 40 }, tags: ["Fewer carbs"],
    meals: [
      { name: "Breakfast", items: [L("egg", 3, "protein"), L("cheddar", 20, "fat"), L("avocado", 50, "fat"), L("berries", 100, "carb")] },
      { name: "Lunch", items: [L("chicken", 160, "protein"), L("greens", 150, "fixed"), L("oliveoil", 1.5, "fat"), L("quinoa", 120, "carb")] },
      { name: "Snack", items: [L("greekyog", 200, "protein"), L("almonds", 20, "fat"), L("apple", 0.5, "carb")] },
      { name: "Dinner", items: [L("beef93", 160, "protein"), L("broccoli", 200, "fixed"), L("sweetpotato", 150, "carb"), L("oliveoil", 1, "fat")] },
    ],
  },
  {
    key: "training-fuel", name: "Training Fuel", description: "Higher carbs to fuel hard training days and recovery.",
    split: { protein: 25, carbs: 50, fat: 25 }, tags: ["Hard training"],
    meals: [
      { name: "Breakfast", items: [L("oats", 70, "carb"), L("banana", 1, "carb"), L("whey", 1, "protein"), L("pb", 1, "fat")] },
      { name: "Lunch", items: [L("chicken", 130, "protein"), L("rice", 200, "carb"), L("vegmix", 150, "fixed"), L("oliveoil", 1, "fat")] },
      { name: "Pre-workout", items: [L("bread", 2, "carb"), L("pb", 1, "fat"), L("apple", 1, "carb")] },
      { name: "Dinner", items: [L("shrimp", 150, "protein"), L("pasta", 220, "carb"), L("broccoli", 150, "fixed"), L("oliveoil", 1, "fat")] },
      { name: "Evening", items: [L("greekyog", 170, "protein"), L("berries", 100, "carb")] },
    ],
  },
  {
    key: "plant-forward", name: "Plant-Forward", description: "Vegetarian: tofu, tempeh, beans, eggs and dairy. No meat or fish.",
    split: { protein: 28, carbs: 42, fat: 30 }, tags: ["Vegetarian"],
    meals: [
      { name: "Breakfast", items: [L("greekyog", 250, "protein"), L("oats", 50, "carb"), L("berries", 100, "carb"), L("chia", 10, "fat")] },
      { name: "Lunch", items: [L("tofu", 200, "protein"), L("quinoa", 180, "carb"), L("vegmix", 150, "fixed"), L("oliveoil", 1, "fat")] },
      { name: "Snack", items: [L("cottage", 200, "protein"), L("apple", 1, "carb"), L("almonds", 15, "fat")] },
      { name: "Dinner", items: [L("tempeh", 120, "protein"), L("egg", 1, "protein"), L("blackbeans", 120, "carb"), L("tortilla", 1, "carb"), L("salsa", 60, "fixed"), L("avocado", 50, "fat")] },
    ],
  },
  {
    key: "busy-day", name: "Busy Day Simple", description: "Minimal cooking: shakes, rotisserie chicken, microwave rice. For travel and long workdays.",
    split: { protein: 32, carbs: 40, fat: 28 }, tags: ["Little cooking"],
    meals: [
      { name: "Breakfast", items: [L("whey", 1, "protein"), L("almondmilk", 1, "fixed"), L("banana", 1, "carb"), L("pb", 1, "fat")] },
      { name: "Lunch", items: [L("chicken", 140, "protein"), L("tortilla", 2, "carb"), L("greens", 60, "fixed"), L("hummus", 40, "fat")] },
      { name: "Snack", items: [L("greekyog", 200, "protein"), L("berries", 100, "carb"), L("almonds", 15, "fat")] },
      { name: "Dinner", items: [L("chicken", 140, "protein"), L("rice", 180, "carb"), L("vegmix", 150, "fixed"), L("cheddar", 15, "fat")] },
    ],
  },
];

export const CALORIE_MIN = 1200;
export const CALORIE_MAX = 5000;

export function getTemplate(key: string): NutritionTemplate | undefined {
  return NUTRITION_TEMPLATES.find((t) => t.key === key);
}

/** Calories → gram targets for a split. Protein and carbs are 4 kcal/g, fat 9. */
export function macroTargets(calories: number, split: Split): Macro {
  return {
    kcal: Math.round(calories),
    protein: Math.round((calories * split.protein) / 100 / 4),
    carbs: Math.round((calories * split.carbs) / 100 / 4),
    fat: Math.round((calories * split.fat) / 100 / 9),
  };
}

const zero = (): Macro => ({ kcal: 0, protein: 0, carbs: 0, fat: 0 });
const add = (a: Macro, b: Macro): Macro => ({ kcal: a.kcal + b.kcal, protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + b.fat });
export function macroOf(food: Food, amount: number): Macro {
  const k = amount / food.per;
  return { kcal: food.macro.kcal * k, protein: food.macro.protein * k, carbs: food.macro.carbs * k, fat: food.macro.fat * k };
}
const roundTo = (x: number, step: number) => Math.round(x / step) * step;
const portion = (food: Food, amount: number) => Math.max(food.min, roundTo(amount, food.step));

export interface PlanItem {
  /** Template slot ("meal.item"); absent on plans saved before swaps existed. */
  slot?: string;
  /** The template's food for this slot, when it was swapped. */
  original?: string;
  food: string;
  name: string;
  amount: number;
  unit: Food["unit"];
  /** e.g. "170 g (6 oz)", "1½ cups (240 g)", "2 eggs". */
  display: string;
  macro: Macro;
  /** The mentor set this amount by hand. */
  edited?: boolean;
}
export interface PlanMeal { name: string; items: PlanItem[]; macro: Macro }
export interface BuiltPlan {
  templateKey: string;
  name: string;
  calories: number;
  targets: Macro;
  totals: Macro;
  meals: PlanMeal[];
  allergens: Allergen[];
  vegetarian: boolean;
  /** Swaps that were applied (invalid ones are dropped). */
  swaps: Swaps;
  /** Edits that were applied (ones for another food or a missing slot are dropped). */
  edits: Edits;
}

/** Largest amount a mentor can type, per unit. */
export const maxAmount = (food: Pick<Food, "unit">) => (food.unit === "g" ? 1500 : 20);

/** Solve a 3×3 linear system with Cramer's rule; null if (nearly) singular. */
function solve3(a: number[][], b: number[]): number[] | null {
  const det = (m: number[][]) =>
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const d = det(a);
  if (Math.abs(d) < 1e-6) return null;
  return [0, 1, 2].map((col) => det(a.map((row, i) => row.map((v, j) => (j === col ? b[i] : v)))) / d);
}

const FRACTIONS: [number, string][] = [[0, ""], [0.25, "¼"], [1 / 3, "⅓"], [0.5, "½"], [2 / 3, "⅔"], [0.75, "¾"]];
function friendly(n: number): string {
  const whole = Math.floor(n + 1e-9);
  const rest = n - whole;
  const [v, s] = FRACTIONS.reduce((best, cur) => (Math.abs(cur[0] - rest) < Math.abs(best[0] - rest) ? cur : best));
  if (Math.abs(v - rest) > 0.13 && rest > 0.87) return String(whole + 1);
  if (!s) return String(whole || (rest > 0.5 ? 1 : 0));
  return whole ? `${whole}${s}` : s;
}

const UNIT_WORDS: Record<Exclude<Food["unit"], "g">, [string, string]> = {
  egg: ["egg", "eggs"], slice: ["slice", "slices"], scoop: ["scoop", "scoops"], tbsp: ["tbsp", "tbsp"],
  tortilla: ["tortilla", "tortillas"], muffin: ["muffin", "muffins"], medium: ["", ""], cup: ["cup", "cups"],
};

export function formatPortion(food: Food, amount: number): string {
  if (food.unit === "g") {
    const g = `${Math.round(amount)} g`;
    if (food.oz) return `${g} (${Math.round((amount / 28.35) * 2) / 2} oz)`;
    if (food.household) {
      const n = amount / food.household.grams;
      if (n >= 0.2) {
        const q = friendly(n);
        return `${q} ${food.household.label}${n > 1.12 ? "s" : ""} (${g})`;
      }
    }
    return g;
  }
  const q = friendly(amount);
  if (food.unit === "medium") return `${q} medium`;
  const [one, many] = UNIT_WORDS[food.unit];
  return `${q} ${amount <= 1 ? one : many}`;
}

/**
 * Build a day of meals at `calories` from template `key`.
 * Scales protein, carb and fat foods separately so protein/carbs/fat land near the split's grams,
 * rounds every portion to a measurable amount, then nudges the largest carb portion to close any
 * calorie gap left by rounding.
 */
export function buildPlan(key: string, calories: number, swaps: Swaps = {}, edits: Edits = {}): BuiltPlan {
  const t = getTemplate(key);
  if (!t) throw new Error("Unknown nutrition template");
  const cal = Math.min(CALORIE_MAX, Math.max(CALORIE_MIN, Math.round(calories)));
  const targets = macroTargets(cal, t.split);
  const applied = validSwaps(t, swaps);
  const appliedEdits: Edits = {};
  const lines = t.meals.flatMap((m, mi) => m.items.map((l, ii) => {
    const slot = slotKey(mi, ii);
    const original = FOODS[l.food];
    const swapped = applied[slot] ? FOODS[applied[slot]] : null;
    return swapped
      ? { ...l, mi, slot, original, food: swapped, amount: equivalentAmount(original, swapped, l.amount, l.role), locked: false }
      : { ...l, mi, slot, original, food: original, locked: false };
  })).flatMap((l) => {
    const e = edits[l.slot];
    if (!e || e.food !== l.food.id) return [l];
    if (e.removed) { appliedEdits[l.slot] = { food: e.food, removed: true }; return []; }
    if (typeof e.amount === "number" && Number.isFinite(e.amount) && e.amount > 0 && e.amount <= maxAmount(l.food)) {
      const amount = Math.round(e.amount * 100) / 100;
      appliedEdits[l.slot] = { food: e.food, amount };
      return [{ ...l, role: "fixed" as FoodRole, amount, locked: true }];
    }
    return [l];
  });

  const fixed = lines.filter((l) => l.role === "fixed").reduce((s, l) => add(s, macroOf(l.food, l.amount)), zero());
  const groups: Exclude<FoodRole, "fixed">[] = ["protein", "carb", "fat"];
  const base = groups.map((g) => lines.filter((l) => l.role === g).reduce((s, l) => add(s, macroOf(l.food, l.amount)), zero()));
  const want = [targets.protein - fixed.protein, targets.carbs - fixed.carbs, targets.fat - fixed.fat];
  const A = [0, 1, 2].map((i) => base.map((m) => [m.protein, m.carbs, m.fat][i]));
  let scale = solve3(A, want);
  const baseKcal = base.reduce((s, m) => s + m.kcal, 0);
  const uniform = baseKcal > 0 ? (cal - fixed.kcal) / baseKcal : 1;
  if (!scale || scale.some((s) => !Number.isFinite(s) || s <= 0)) scale = [uniform, uniform, uniform];
  scale = scale.map((s) => Math.min(3.5, Math.max(0.35, s)));

  const amounts = lines.map((l) => (l.role === "fixed" ? l.amount : portion(l.food, l.amount * scale![groups.indexOf(l.role)])));

  // Rounding leaves a gap. Greedy pass: move one portion one step at a time while that brings
  // calories and macros closer to target (relative error), never below a food's minimum.
  const err = (m: Macro) =>
    ((m.kcal - targets.kcal) / targets.kcal) ** 2 * 2 + ((m.protein - targets.protein) / targets.protein) ** 2 +
    ((m.carbs - targets.carbs) / targets.carbs) ** 2 + ((m.fat - targets.fat) / targets.fat) ** 2;
  const total = () => lines.reduce((s, l, i) => add(s, macroOf(l.food, amounts[i])), zero());
  for (let iter = 0; iter < 60; iter++) {
    const cur = total();
    let best = { i: -1, d: 0, e: err(cur) - 1e-9 };
    lines.forEach((l, i) => {
      if (l.role === "fixed") return;
      for (const d of [-1, 1]) {
        const next = amounts[i] + d * l.food.step;
        if (next < l.food.min - 1e-9 || next > l.amount * 4) continue;
        const delta = macroOf(l.food, d * l.food.step);
        const e = err(add(cur, delta));
        if (e < best.e) best = { i, d, e };
      }
    });
    if (best.i < 0) break;
    amounts[best.i] = Math.round((amounts[best.i] + best.d * lines[best.i].food.step) * 100) / 100;
  }

  const meals: PlanMeal[] = t.meals.map((m, mi) => {
    const items = lines.map((l, i) => ({ l, i })).filter(({ l }) => l.mi === mi).map(({ l, i }) => {
      const macro = macroOf(l.food, amounts[i]);
      return { slot: l.slot, ...(l.food.id !== l.original.id ? { original: l.original.id } : {}), food: l.food.id, name: l.food.name, amount: Math.round(amounts[i] * 100) / 100, unit: l.food.unit, display: formatPortion(l.food, amounts[i]), macro: roundMacro(macro), ...(l.locked ? { edited: true } : {}) };
    });
    return { name: m.name, items, macro: roundMacro(items.reduce((s, x) => add(s, x.macro), zero())) };
  });
  const used = lines.map((l) => l.food);
  return {
    templateKey: t.key, name: t.name, calories: cal, targets, swaps: applied, edits: appliedEdits,
    totals: roundMacro(meals.reduce((s, m) => add(s, m.macro), zero())),
    meals,
    allergens: [...new Set(used.flatMap((x) => x.allergens ?? []))].sort(),
    vegetarian: used.every((x) => x.vegetarian),
  };
}

function roundMacro(m: Macro): Macro {
  return { kcal: Math.round(m.kcal), protein: Math.round(m.protein), carbs: Math.round(m.carbs), fat: Math.round(m.fat) };
}

/* --------------------------------- swaps --------------------------------- */

/** Does a built plan still meet its goals? Calories within 4%, each macro within 10% (or 8 g). */
export function onTarget(p: Pick<BuiltPlan, "totals" | "targets">): boolean {
  const close = (a: number, b: number, rel: number, abs: number) => Math.abs(a - b) <= Math.max(b * rel, abs);
  return close(p.totals.kcal, p.targets.kcal, 0.04, 0) && close(p.totals.protein, p.targets.protein, 0.1, 8)
    && close(p.totals.carbs, p.targets.carbs, 0.1, 8) && close(p.totals.fat, p.targets.fat, 0.1, 8);
}

export interface SwapOption {
  food: string;
  name: string;
  /** The portion this food would be in that slot after the day re-balances. */
  display: string;
  current: boolean;
  original: boolean;
  onTarget: boolean;
  allergens: Allergen[];
}

/**
 * Every food that can go in `slot`, with the portion it would get and whether the re-balanced day
 * still meets the plan's calories and macros. Clients only get the on-target ones.
 */
export function swapOptions(templateKey: string, calories: number, swaps: Swaps, slot: string, edits: Edits = {}): SwapOption[] {
  const t = getTemplate(templateKey);
  const role = t ? slotRole(t, slot) : null;
  if (!t || !role) return [];
  const [mi, ii] = slot.split(".").map(Number);
  const originalId = t.meals[mi].items[ii].food;
  const currentId = validSwaps(t, swaps)[slot] ?? originalId;
  return SWAP_GROUPS[role].map((id) => {
    const p = buildPlan(templateKey, calories, { ...swaps, [slot]: id }, edits);
    const item = p.meals[mi].items.find((x) => x.slot === slot);
    return { food: id, name: FOODS[id].name, display: item?.display ?? "", current: id === currentId, original: id === originalId, onTarget: onTarget(p), allergens: FOODS[id].allergens ?? [] };
  });
}

/** Mentor's swaps with the client's own swaps on top. */
export const effectiveSwaps = (p: Pick<NutritionPlan, "swaps" | "clientSwaps">): Swaps => ({ ...p.swaps, ...p.clientSwaps });

/* ------------------------------ saved plans ------------------------------ */

export interface NutritionPlan {
  clientId: string;
  templateKey: string;
  name: string;
  calories: number;
  targets: Macro;
  waterGlasses: number;
  meals: PlanMeal[];
  allergens: Allergen[];
  /** The mentor's swaps. */
  swaps: Swaps;
  /** Swaps the client made themselves, applied on top of the mentor's. */
  clientSwaps: Swaps;
  /** The mentor's hand edits (amounts and removed lines). */
  edits: Edits;
  notes: string | null;
  /** Mentor-set meal times ("HH:MM") by meal index; null or missing = default for that meal. */
  mealTimes: (string | null)[];
  /** Times the client moved meals to on their own timeline; null or missing = the plan's time. */
  clientMealTimes: (string | null)[];
  updatedAt: string;
}

/* ------------------------------- meal times ------------------------------- */

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
export const mealTimesSchema = z.array(z.string().regex(HHMM, "Use a time like 07:30.").nullable()).max(8).default([]);

/** A sensible default time for a meal from its name and place in the day. */
export function defaultMealTime(name: string, index: number, meals: { name: string }[]): string {
  const n = name.toLowerCase();
  if (n.includes("breakfast")) return "07:30";
  if (n.includes("lunch")) return "12:00";
  if (n.includes("dinner") || n.includes("supper")) return "18:00";
  if (n.includes("pre-workout") || n.includes("pre workout")) return "16:30";
  if (n.includes("evening") || n.includes("late")) return "20:00";
  const lunch = meals.findIndex((m) => m.name.toLowerCase().includes("lunch"));
  if (n.includes("snack")) return lunch >= 0 && index < lunch ? "10:00" : "15:00";
  return ["07:30", "10:00", "12:00", "15:00", "18:00", "20:00", "21:00", "21:30"][Math.min(index, 7)];
}

export interface ScheduledMeal {
  index: number; name: string;
  /** When the meal shows: the client's time if they moved it, else the plan's. */
  time: string;
  /** The plan's time: the mentor's, else the default. */
  planTime: string;
  meal: PlanMeal;
  /** The mentor set this meal's time. */
  custom: boolean;
  /** The client moved this meal to a different time. */
  moved: boolean;
}

const validTime = (t: string | null | undefined): t is string => !!t && HHMM.test(t);

/** The plan's meals with their times (client's time, else mentor's, else the default), in time order. */
export function mealSchedule(plan: Pick<NutritionPlan, "meals" | "mealTimes"> & { clientMealTimes?: (string | null)[] }): ScheduledMeal[] {
  return plan.meals
    .map((meal, index) => {
      const set = plan.mealTimes?.[index];
      const custom = validTime(set);
      const planTime = custom ? set : defaultMealTime(meal.name, index, plan.meals);
      const mine = plan.clientMealTimes?.[index];
      const moved = validTime(mine) && mine !== planTime;
      return { index, name: meal.name, time: moved ? mine! : planTime, planTime, meal, custom, moved };
    })
    .sort((a, b) => a.time.localeCompare(b.time) || a.index - b.index);
}

export const clientMealTimeSchema = z.object({
  mealIndex: z.number().int().min(0).max(7),
  /** null = back to the plan's time. */
  time: z.string().regex(HHMM, "Use a time like 07:30.").nullable(),
});

/** Client meal times to keep when the mentor re-saves a plan: only if the meals are the same ones. */
export function keepClientMealTimes(prev: Pick<NutritionPlan, "meals" | "clientMealTimes"> | null, meals: { name: string }[]): (string | null)[] {
  if (!prev || prev.meals.length !== meals.length || prev.meals.some((m, i) => m.name !== meals[i].name)) return [];
  return meals.map((_, i) => prev.clientMealTimes?.[i] ?? null);
}

export const assignPlanSchema = z.object({
  clientId: z.uuid(),
  templateKey: z.string().refine((k) => !!getTemplate(k), "Pick a template."),
  calories: z.number().int().min(CALORIE_MIN, `Use at least ${CALORIE_MIN} calories.`).max(CALORIE_MAX, `Use at most ${CALORIE_MAX} calories.`),
  waterGlasses: z.number().int().min(4).max(20),
  notes: z.string().trim().max(1000).nullable(),
  swaps: z.record(z.string().regex(/^\d{1,2}\.\d{1,2}$/), z.string().max(40)).default({})
    .refine((r) => Object.keys(r).length <= 40, "Too many swaps."),
  mealTimes: mealTimesSchema,
  edits: z.record(z.string().regex(/^\d{1,2}\.\d{1,2}$/), z.object({
    food: z.string().max(40),
    amount: z.number().positive().max(1500).optional(),
    removed: z.boolean().optional(),
  })).default({}).refine((r) => Object.keys(r).length <= 60, "Too many edits."),
});
export type AssignPlanInput = z.input<typeof assignPlanSchema>;

/* -------------------------------- check-ins ------------------------------- */

export interface NutritionCheckin {
  date: string;
  /** 1–5: how closely the day followed the plan. */
  planRating: number;
  proteinHit: boolean;
  waterGlasses: number;
  produce: boolean;
}

export const checkinSchema = z.object({
  planRating: z.number().int().min(1).max(5),
  proteinHit: z.boolean(),
  waterGlasses: z.number().int().min(0).max(30),
  produce: z.boolean(),
});
export type CheckinInput = z.input<typeof checkinSchema>;

export const PLAN_RATING_LABELS = ["", "Off plan", "Rough day", "About half", "Mostly", "Nailed it"] as const;

export interface NutritionStats {
  days: number;
  logged: number;
  avgRating: number | null;
  proteinDays: number;
  avgWater: number | null;
  waterGoalDays: number;
  produceDays: number;
}

/** Adherence over the given dates (most recent window), from whatever check-ins exist. */
export function nutritionStats(checkins: NutritionCheckin[], dates: string[], waterGoal: number): NutritionStats {
  const set = new Set(dates);
  const inRange = checkins.filter((c) => set.has(c.date));
  const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
  return {
    days: dates.length,
    logged: inRange.length,
    avgRating: avg(inRange.map((c) => c.planRating)),
    proteinDays: inRange.filter((c) => c.proteinHit).length,
    avgWater: avg(inRange.map((c) => c.waterGlasses)),
    waterGoalDays: inRange.filter((c) => c.waterGlasses >= waterGoal).length,
    produceDays: inRange.filter((c) => c.produce).length,
  };
}

export const clientSwapSchema = z.object({
  slot: z.string().regex(/^\d{1,2}\.\d{1,2}$/),
  food: z.string().max(40),
});
export type ClientSwapInput = z.input<typeof clientSwapSchema>;

/* ------------------------------ meal check-offs ----------------------------- */

export interface MealCheck { date: string; mealIndex: number }

export const mealCheckSchema = z.object({ mealIndex: z.number().int().min(0).max(7), done: z.boolean() });

/** Meals ticked per day over `dates`, against the plan's meal count. Optional data: no streaks, no judgement. */
export function mealStats(checks: MealCheck[], dates: string[], mealCount: number, today: string) {
  const perDay = dates.map((d) => new Set(checks.filter((c) => c.date === d && c.mealIndex < mealCount).map((c) => c.mealIndex)).size);
  const done = perDay.reduce((a, b) => a + b, 0);
  const possible = mealCount * dates.length;
  return {
    today: new Set(checks.filter((c) => c.date === today && c.mealIndex < mealCount).map((c) => c.mealIndex)).size,
    done, possible, pct: possible ? Math.round((done / possible) * 100) : null,
  };
}

/** A suggested 1–5 plan rating from how many meals were ticked, or null when none were. */
export function suggestedPlanRating(ticked: number, mealCount: number): number | null {
  if (!ticked || !mealCount) return null;
  return Math.max(1, Math.min(5, Math.round(1 + (4 * ticked) / mealCount)));
}
