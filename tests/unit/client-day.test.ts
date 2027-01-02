import { describe, expect, it } from "vitest";
import type { DayItem } from "@/lib/domain/accountability";
import { buildClientDay, clampDay } from "@/lib/domain/client-day";
import type { ScheduledMeal } from "@/lib/domain/nutrition";
import type { Habit } from "@/lib/domain/types";

const habit = (id: string, over: Partial<Habit> = {}): Habit => ({
  id, clientId: "c", title: id, description: null, pillar: "mind", completionType: "checkbox", targetValue: null, targetUnit: null,
  isWorkout: false, startDate: "2026-01-01", endDate: null, daysOfWeek: [0, 1, 2, 3, 4, 5, 6], oneTimeDate: null, isActive: true, sortOrder: 0, ...over,
});
const item = (h: Habit, status?: "completed" | "excused"): DayItem => ({ habit: h, isRestDay: false, completion: status ? { id: "x", habitId: h.id, clientId: "c", date: "2027-01-05", status, valueNumeric: null } as never : null });
const meal = (index: number, name: string, time: string): ScheduledMeal => ({ index, name, time, planTime: time, custom: false, moved: false, meal: { name, items: [], macro: { kcal: 500, protein: 30, carbs: 50, fat: 15 } } } as ScheduledMeal);

const items = [item(habit("journal", { scheduledTime: "05:45" }), "completed"), item(habit("lift", { scheduledTime: "06:00", isWorkout: true, pillar: "body" })), item(habit("read"))];
const meals = [meal(0, "Breakfast", "07:30"), meal(1, "Lunch", "12:00")];

describe("client day for the mentor", () => {
  it("orders commitments and meals by time, anytime last, and highlights the next one", () => {
    const d = buildClientDay({ date: "2027-01-05", today: "2027-01-05", nowMinutes: 10 * 60 + 53, items, meals, eaten: new Set([0]), workout: { name: "Upper body A", templateId: null, items: [] } });
    expect(d.rows.map((r) => r.key)).toEqual(["journal", "lift", "meal-0", "meal-1", "read"]);
    expect(d.rows.map((r) => r.status)).toEqual(["done", "late", "done", "next", "later"]);
    expect(d.nextLabel).toBe("Lunch");
    expect(d.counts).toEqual({ done: 1, missed: 0, total: 3 });
    expect(d.rows[1].kind === "habit" && d.rows[1].workout?.name).toBe("Upper body A");
  });
  it("marks a past day's open items missed, and leaves excused ones out of the count", () => {
    const d = buildClientDay({ date: "2027-01-04", today: "2027-01-05", nowMinutes: 0, items: [...items.slice(0, 2), item(habit("read"), "excused")], meals, eaten: new Set(), workout: null });
    expect(d.rows.map((r) => r.status)).toEqual(["done", "missed", "missed", "missed", "excused"]);
    expect(d.counts).toEqual({ done: 1, missed: 1, total: 2 });
  });
  it("shows a future day as planned, and unknown meal ticks as planned", () => {
    const f = buildClientDay({ date: "2027-01-06", today: "2027-01-05", nowMinutes: 0, items, meals, eaten: null, workout: null });
    expect(f.when).toBe("future");
    expect(new Set(f.rows.filter((r) => r.key !== "journal").map((r) => r.status))).toEqual(new Set(["planned"]));
    const old = buildClientDay({ date: "2026-12-20", today: "2027-01-05", nowMinutes: 0, items: [], meals, eaten: null, workout: null });
    expect(old.mealsKnown).toBe(false);
    expect(old.rows.every((r) => r.status === "planned")).toBe(true);
  });
  it("keeps the requested day within a week either side of today", () => {
    expect(clampDay(undefined, "2027-01-05")).toBe("2027-01-05");
    expect(clampDay("nope", "2027-01-05")).toBe("2027-01-05");
    expect(clampDay("2027-01-02", "2027-01-05")).toBe("2027-01-02");
    expect(clampDay("2026-12-01", "2027-01-05")).toBe("2026-12-30");
    expect(clampDay("2027-03-01", "2027-01-05")).toBe("2027-01-11");
  });
  it("shows the plan's workout even when the routine has no workout that day", () => {
    const w = { name: "HIIT", templateId: null, items: [] };
    const d = buildClientDay({ date: "2027-01-04", today: "2027-01-05", nowMinutes: 0, items: [item(habit("read"))], meals: [], eaten: null, workout: w, workoutLogged: true });
    const row = d.rows.find((r) => r.kind === "workout");
    expect(row?.status).toBe("done");
    expect(d.counts.total).toBe(1);
  });
});
