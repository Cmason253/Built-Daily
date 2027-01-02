import type { Exercise } from "./workouts";

/**
 * Keyword search over the exercise library: "chest", "legs", "abs", "dumbbells", "bands", "home",
 * or any mix ("chest dumbbell"). Muscle groups come from the exercise's name (so custom exercises
 * work too), with a few overrides where the name doesn't say it.
 */
export const MUSCLE_GROUPS = ["chest", "back", "shoulders", "arms", "legs", "abs"] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

/** Quick filters shown as chips above the search box: [label, query]. */
export const QUICK_FILTERS: [string, string][] = [
  ["Chest", "chest"], ["Back", "back"], ["Shoulders", "shoulders"], ["Arms", "arms"], ["Legs", "legs"], ["Abs", "abs"],
  ["Dumbbells", "dumbbells"], ["Bands", "bands"], ["Bodyweight", "bodyweight"], ["At home", "home"], ["Cardio", "cardio"],
];

const OVERRIDES: Record<string, string[]> = {
  dips: ["chest", "arms", "triceps"],
  "chair dip": ["arms", "triceps"],
  "pike push-up": ["shoulders", "arms", "triceps"],
  "face pull": ["shoulders", "back", "rear delts"],
  "door-anchored band face pull": ["shoulders", "back", "rear delts"],
  "band pull-apart": ["shoulders", "back", "rear delts"],
  "rear delt machine": ["shoulders", "back", "rear delts"],
  superman: ["back", "abs", "lower back"],
  "farmer carry": ["abs", "grip", "full body"],
  "kettlebell swing": ["legs", "glutes", "hamstrings", "full body"],
  "dumbbell thruster": ["legs", "quads", "shoulders", "full body"],
  "dumbbell renegade row": ["back", "abs", "full body"],
  "mountain climbers": ["abs", "full body"],
  "bird dog": ["abs", "lower back"],
  "dead bug": ["abs"],
  "pallof press": ["abs", "obliques"],
  "russian twist": ["abs", "obliques"],
  "side plank": ["abs", "obliques"],
  "bicycle crunch": ["abs", "obliques"],
  "pull-up": ["back", "lats", "arms", "biceps"],
  deadlift: ["back", "legs", "hamstrings", "glutes"],
  "trap bar deadlift": ["back", "legs", "quads", "glutes"],
};

/** Each rule: a pattern in the name → the groups (and finer words) it means. Checked in order; all that match apply. */
const RULES: [RegExp, string[]][] = [
  [/\b(crunch|plank|sit-?up|hollow|flutter|leg raise|knee raise|twist|ab wheel|abs?)\b/, ["abs"]],
  [/\b(rear delt|reverse fly|pull-?apart)\b/, ["shoulders", "back", "rear delts"]],
  [/\b(chest|bench|push-?ups?|pec|floor press|incline)\b/, ["chest"]],
  [/\bfly\b/, ["chest"]],
  [/\b(rows?|pulldown|pull-?ups?|chin-?ups?|lat)\b/, ["back", "lats"]],
  [/\b(shoulder|overhead press|military|lateral raise|front raise|delts?|upright row)\b/, ["shoulders"]],
  [/\bcurls?\b/, ["arms", "biceps"]],
  [/\b(triceps?|skull|pushdown|kickback)\b/, ["arms", "triceps"]],
  [/\b(squats?|lunges?|leg press|leg extensions?|quad|step-?ups?|wall sit)\b/, ["legs", "quads", "glutes"]],
  [/\bleg curls?\b/, ["legs", "hamstrings"]],
  [/\b(hamstring|romanian|rdl|deadlift|good morning)\b/, ["legs", "hamstrings", "glutes"]],
  [/\b(glute|hip thrust|bridge)\b/, ["legs", "glutes"]],
  [/\bcalf\b/, ["legs", "calves"]],
];

const norm = (s: string) => s.toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ").trim();

/** Muscle groups (plus finer words like "biceps") for an exercise, from its name. */
export function muscleTags(name: string): string[] {
  const n = norm(name);
  if (OVERRIDES[n]) return OVERRIDES[n];
  const tags = new Set<string>();
  for (const [re, t] of RULES) {
    if (!re.test(n)) continue;
    // "Hamstring curl" and "leg curl" are legs, not biceps.
    if (t.includes("biceps") && /\b(hamstring|leg)\b/.test(n)) continue;
    t.forEach((x) => tags.add(x));
  }
  return [...tags];
}

const HOME_EQUIPMENT = /\b(bodyweight|dumbbells?|bands?|chair|mat)\b/;

/** Words an exercise can be found by other than its name: muscles, equipment, category, "home". */
export function searchTags(e: Pick<Exercise, "name" | "category" | "equipment">): string {
  const eq = norm(e.equipment ?? "");
  const words = [eq, e.category, ...muscleTags(e.name)];
  if (/dumbbell/.test(eq) || /dumbbell/.test(norm(e.name))) words.push("dumbbells db");
  if (/band/.test(eq) || /\bband\b/.test(norm(e.name))) words.push("bands resistance band");
  if (/door/.test(eq)) words.push("door anchor");
  if (/bodyweight/.test(eq) || eq === "" || eq === "none") words.push("bodyweight no equipment");
  if (HOME_EQUIPMENT.test(eq) || eq === "" || eq === "none") words.push("home at home");
  if (e.category === "core") words.push("abs core");
  if (e.category === "cardio" || e.category === "conditioning") words.push("cardio conditioning");
  if (muscleTags(e.name).includes("abs")) words.push("core");
  if (muscleTags(e.name).some((t) => t === "biceps" || t === "triceps")) words.push("arms");
  return words.join(" ");
}

/** Plural and short forms people type: "legs" → "leg", "ab" → "abs". */
const ALIASES: Record<string, string> = { ab: "abs", db: "dumbbell", dbs: "dumbbell", bicep: "biceps", tricep: "triceps", glute: "glutes", quads: "quad", lats: "lat", delt: "delts", cardio: "cardio", core: "core" };
/** Words that name a muscle group or kind of equipment: matched against tags only, so "back" isn't "Back squat". */
const KEYWORDS = new Set(["chest", "back", "shoulder", "arm", "leg", "abs", "core", "glutes", "quad", "hamstring", "biceps", "triceps", "lat", "calve", "oblique", "cardio", "home", "bodyweight", "dumbbell", "band", "door"]);
const stem = (w: string) => ALIASES[w] ?? (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);

/**
 * Exercises matching every word of the query, best matches first (name matches before tag matches),
 * then alphabetical. An empty query returns the list unchanged.
 */
export function searchExercises<T extends Pick<Exercise, "name" | "category" | "equipment">>(list: T[], query: string): T[] {
  const words = norm(query).split(" ").filter(Boolean).map(stem);
  if (words.length === 0) return list;
  const scored: { e: T; score: number }[] = [];
  for (const e of list) {
    const tags = searchTags(e), name = norm(e.name);
    if (!words.every((w) => (KEYWORDS.has(w) ? tags.includes(w) : name.includes(w) || tags.includes(w)))) continue;
    const score = words.reduce((s, w) => s + (name.startsWith(w) ? 3 : name.includes(w) ? 2 : 1), 0);
    scored.push({ e, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.e.name.localeCompare(b.e.name)).map((x) => x.e);
}
