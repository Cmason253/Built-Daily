import { describe, expect, it } from "vitest";
import {
  addCardioToDays, dateInWeek, describeItem, isTimedCardio, formatSet, fromTemplate, lastTime, assignToDays, upcomingDated, markPersonalRecords, planSchema, routineWorkoutGaps, templateSchema, workoutForDay,
  type WorkoutPlan,
} from "@/lib/domain/workouts";
import type { Habit } from "@/lib/domain/types";

const A = "00000000-0000-4000-8000-0000000000a1";
const B = "00000000-0000-4000-8000-0000000000b2";
const item = (exerciseId = A) => ({ exerciseId, name: "Bench press", sets: 3, reps: "8", restSeconds: 90, notes: null });

const plan: WorkoutPlan = {
  id: "p", clientId: "c", name: "Plan", startsOn: "2026-12-01", endsOn: "2026-12-31",
  days: { 1: { name: "Upper", templateId: null, items: [item()] } },
};

describe("workout plan schedule", () => {
  it("returns the workout for the weekday inside the plan dates", () => {
    expect(workoutForDay(plan, "2026-12-14")?.name).toBe("Upper"); // Monday
    expect(workoutForDay(plan, "2026-12-15")).toBeNull(); // Tuesday: day off
  });
  it("returns nothing before the start or after the end", () => {
    expect(workoutForDay(plan, "2026-11-30")).toBeNull();
    expect(workoutForDay(plan, "2027-01-04")).toBeNull();
    expect(workoutForDay(null, "2026-12-14")).toBeNull();
  });
  it("copies a template so later template edits don't change the plan", () => {
    const t = { id: B, name: "T", description: null, items: [item()] };
    const copy = fromTemplate(t);
    t.items[0].sets = 9;
    expect(copy.items[0].sets).toBe(3);
    expect(copy.templateId).toBe(B);
  });
});

describe("personal records", () => {
  const set = (weightLb: number | null, reps: number | null = 5, exerciseId = A, setNumber = 1) => ({ exerciseId, setNumber, reps, weightLb });
  it("first-ever log is a baseline, not a PR", () => {
    expect(markPersonalRecords([set(135)], []).map((s) => s.isPersonalRecord)).toEqual([false]);
  });
  it("beating the best earlier weight is a PR; tying is not", () => {
    const hist = [{ exerciseId: A, weightLb: 185, reps: 5 }];
    expect(markPersonalRecords([set(185), set(190, 3, A, 2)], hist).map((s) => s.isPersonalRecord)).toEqual([false, true]);
  });
  it("only the heaviest new set of an exercise is flagged", () => {
    const hist = [{ exerciseId: A, weightLb: 100, reps: 5 }];
    const out = markPersonalRecords([set(105, 5, A, 1), set(110, 5, A, 2), set(108, 5, A, 3)], hist);
    expect(out.map((s) => s.isPersonalRecord)).toEqual([false, true, false]);
  });
  it("ignores sets without reps or weight, and other exercises", () => {
    const hist = [{ exerciseId: A, weightLb: 100, reps: 5 }];
    expect(markPersonalRecords([set(200, 0), set(null, 10), set(300, 5, B)], hist).some((s) => s.isPersonalRecord)).toBe(false);
  });
});

describe("last time", () => {
  it("uses the most recent workout that included the exercise", () => {
    const s = (setNumber: number, weightLb: number) => ({ exerciseId: A, setNumber, reps: 5, weightLb, isPersonalRecord: false });
    const map = lastTime([
      { id: "1", performedOn: "2026-12-01", title: "x", durationMinutes: null, perceivedEffort: null, sets: [s(1, 100)] },
      { id: "2", performedOn: "2026-12-08", title: "x", durationMinutes: null, perceivedEffort: null, sets: [s(2, 115), s(1, 110)] },
    ]);
    expect(map.get(A)?.on).toBe("2026-12-08");
    expect(map.get(A)?.sets.map((x) => x.weightLb)).toEqual([110, 115]);
  });
});

describe("validation and formatting", () => {
  it("requires at least one exercise in a template", () => {
    expect(templateSchema.safeParse({ name: "Upper", items: [] }).success).toBe(false);
    expect(templateSchema.safeParse({ name: "Upper", items: [item()] }).success).toBe(true);
  });
  it("rejects plans with no days or an end before the start", () => {
    const base = { name: "Plan", startsOn: "2026-12-01", days: { "1": { name: "Upper", templateId: null, items: [item()] } } };
    expect(planSchema.safeParse(base).success).toBe(true);
    expect(planSchema.safeParse({ ...base, days: {} }).success).toBe(false);
    expect(planSchema.safeParse({ ...base, endsOn: "2026-11-01" }).success).toBe(false);
  });
  it("formats sets and prescriptions", () => {
    expect(describeItem({ sets: 4, reps: "6-8", restSeconds: 120 })).toBe("4 × 6-8 · rest 2 min");
    expect(describeItem({ sets: 3, reps: "10", restSeconds: 45 })).toBe("3 × 10 · rest 45s");
    expect(formatSet({ reps: 5, weightLb: 225 })).toBe("225 lb × 5");
    expect(formatSet({ reps: 12, weightLb: null })).toBe("12 reps");
  });
});

describe("routine vs workout plan", () => {
  const habit = (over: Partial<Habit> = {}): Habit => ({
    id: "h1", clientId: "c", title: "20-minute home workout", description: null, pillar: "body", completionType: "checkbox", targetValue: null, targetUnit: null,
    isWorkout: true, startDate: "2026-12-01", endDate: null, daysOfWeek: [1, 2, 3, 4, 5], oneTimeDate: null, isActive: true, sortOrder: 0, ...over,
  });
  const mwf: WorkoutPlan = { ...plan, days: { 1: plan.days[1]!, 3: plan.days[1]!, 5: plan.days[1]! } };

  it("lists routine workout days that have no planned workout", () => {
    expect(routineWorkoutGaps(mwf, [habit()], [], "2026-12-15")).toEqual(["Tue", "Thu"]);
  });
  it("is empty when the plan covers every routine workout day", () => {
    expect(routineWorkoutGaps(mwf, [habit({ daysOfWeek: [1, 3, 5] })], [], "2026-12-15")).toEqual([]);
  });
  it("ignores non-workout commitments, rest days and clients without a plan", () => {
    expect(routineWorkoutGaps(mwf, [habit({ isWorkout: false })], [], "2026-12-15")).toEqual([]);
    expect(routineWorkoutGaps(null, [habit()], [], "2026-12-15")).toEqual([]);
    const rest = [{ id: "r", clientId: "c", date: "2026-12-15", reason: null }] as never;
    expect(routineWorkoutGaps(mwf, [habit()], rest, "2026-12-15")).toEqual(["Thu"]);
  });
});

describe("quick assign", () => {
  const t = { id: B, name: "Home 20", items: [item(), item(B)] } as never;
  it("creates a plan starting today when there is none", () => {
    const p = assignToDays(null, t, [2], "2026-12-22");
    expect(p).toMatchObject({ name: "Training plan", startsOn: "2026-12-22", endsOn: null });
    expect(p.days[2]?.name).toBe("Home 20");
    expect(Object.keys(p.days)).toEqual(["2"]);
  });
  it("adds days to an existing plan without touching the others", () => {
    const p = assignToDays(plan, t, [2, 4, 2], "2026-12-22");
    expect(p.days[1]?.name).toBe("Upper");
    expect(p.days[2]?.name).toBe("Home 20");
    expect(p.days[4]?.items).toHaveLength(2);
    expect(p.startsOn).toBe("2026-12-01");
  });
  it("reopens an ended plan and starts a future plan today", () => {
    expect(assignToDays({ ...plan, endsOn: "2026-12-10" }, t, [2], "2026-12-22").endsOn).toBeNull();
    expect(assignToDays({ ...plan, startsOn: "2027-01-05", endsOn: null }, t, [2], "2026-12-22").startsOn).toBe("2026-12-22");
  });
  it("week only: puts the workout on that week's dates and leaves the weekly repeat alone", () => {
    // Today Tue 2026-12-22; plan next week (Mon 2026-12-28).
    const p = assignToDays(plan, t, [1, 3], "2026-12-22", { weekStart: "2026-12-28", repeat: false });
    expect(p.days[1]?.name).toBe("Upper");
    expect(Object.keys(p.dated ?? {}).sort()).toEqual(["2026-12-28", "2026-12-30"]);
    const withPlan = { ...plan, ...p, id: "x" } as WorkoutPlan;
    expect(workoutForDay(withPlan, "2026-12-28")?.name).toBe("Home 20");
    expect(workoutForDay(withPlan, "2026-12-21")?.name).toBe("Upper");
    expect(upcomingDated(withPlan, "2026-12-22").map((x) => x.date)).toEqual(["2026-12-28", "2026-12-30"]);
  });
  it("week only skips days already past, and a later weekly pick clears that week's one-off", () => {
    const p = assignToDays(plan, t, [1, 4], "2026-12-22", { weekStart: "2026-12-21", repeat: false });
    expect(Object.keys(p.dated ?? {})).toEqual(["2026-12-24"]);
    const again = assignToDays({ ...plan, ...p, id: "x" } as WorkoutPlan, t, [4], "2026-12-22", { weekStart: "2026-12-21", repeat: true });
    expect(again.dated).toEqual({});
    expect(dateInWeek("2026-12-28", 0)).toBe("2027-01-03");
  });
});

describe("add cardio", () => {
  const walk = { exerciseId: "00000000-0000-4000-8000-0000000000aa", name: "Outdoor walk", sets: 1, reps: "30 min", restSeconds: null, notes: null };
  const upper = { name: "Upper", templateId: null, items: [{ exerciseId: "00000000-0000-4000-8000-0000000000bb", name: "Bench press", sets: 3, reps: "8", restSeconds: 90, notes: null }] };
  const base = { id: "p", clientId: "c", name: "Plan", startsOn: "2026-12-01", endsOn: null, days: { 1: upper }, dated: {} } as WorkoutPlan;
  it("joins the workout already on a day, and makes a cardio-only day where there is none", () => {
    const p = addCardioToDays(base, walk, [1, 3], "2026-12-22");
    expect(p.days[1]?.items.map((i) => i.name)).toEqual(["Bench press", "Outdoor walk"]);
    expect(p.days[3]).toMatchObject({ name: "Outdoor walk", items: [walk] });
  });
  it("replaces the same activity rather than doubling it, and can target one week only", () => {
    const once = addCardioToDays(base, walk, [1], "2026-12-22");
    const twice = addCardioToDays({ ...base, ...once, id: "p" } as WorkoutPlan, { ...walk, reps: "45 min" }, [1], "2026-12-22");
    expect(twice.days[1]?.items.filter((i) => i.name === "Outdoor walk").map((i) => i.reps)).toEqual(["45 min"]);
    const week = addCardioToDays(base, walk, [1], "2026-12-22", { weekStart: "2026-12-28", repeat: false });
    expect(week.days[1]?.items).toHaveLength(1);
    expect(week.dated?.["2026-12-28"]?.items.map((i) => i.name)).toEqual(["Bench press", "Outdoor walk"]);
  });
  it("shows a timed walk as minutes", () => {
    expect(isTimedCardio(walk)).toBe(true);
    expect(describeItem(walk)).toBe("30 min");
    expect(describeItem({ sets: 3, reps: "8", restSeconds: null })).toBe("3 × 8");
  });
});
