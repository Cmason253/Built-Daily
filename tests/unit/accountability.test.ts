import { describe, expect, it } from "vitest";
import { pct, tallyRange } from "@/lib/domain/accountability";
import type { Habit, HabitCompletion } from "@/lib/domain/types";

const habit = (over: Partial<Habit> = {}): Habit => ({
  id: "h1", clientId: "c1", title: "Workout", description: null, pillar: "body", completionType: "checkbox", targetValue: null, targetUnit: null,
  isWorkout: true, startDate: "2026-12-01", endDate: null, daysOfWeek: [1, 3, 5], oneTimeDate: null, isActive: true, sortOrder: 0, ...over,
});
const done = (date: string, status: HabitCompletion["status"] = "completed", habitId = "h1"): HabitCompletion => ({
  id: `${habitId}-${date}`, habitId, clientId: "c1", date, status, valueNumeric: null, textResponse: null, clientNote: null, updatedAt: "",
});
// Week of Mon 2026-12-07: scheduled Mon 7, Wed 9, Fri 11
const base = { habits: [habit()], restDays: [], from: "2026-12-07", to: "2026-12-13", today: "2026-12-14" };

describe("accountability", () => {
  it("only counts commitments actually scheduled that day", () => {
    const t = tallyRange({ ...base, completions: [done("2026-12-07"), done("2026-12-09")] });
    expect(t.counted).toBe(3);
    expect(t.completed).toBe(2);
    expect(pct(t)).toBe(67);
  });
  it("excused commitments leave the denominator", () => {
    const t = tallyRange({ ...base, completions: [done("2026-12-07"), done("2026-12-09"), done("2026-12-11", "excused")] });
    expect(t.counted).toBe(2);
    expect(pct(t)).toBe(100);
  });
  it("rest days remove workout commitments from the denominator", () => {
    const t = tallyRange({ ...base, restDays: [{ clientId: "c1", date: "2026-12-11" }], completions: [done("2026-12-07"), done("2026-12-09")] });
    expect(pct(t)).toBe(100);
  });
  it("does not penalize today's unfinished commitments", () => {
    const t = tallyRange({ ...base, from: "2026-12-14", to: "2026-12-14", completions: [] });
    expect(t.counted).toBe(0);
    expect(pct(t)).toBeNull();
    const t2 = tallyRange({ ...base, from: "2026-12-14", to: "2026-12-14", completions: [done("2026-12-14")] });
    expect(pct(t2)).toBe(100);
  });
  it("ignores dates before the habit started and inactive habits", () => {
    expect(tallyRange({ ...base, habits: [habit({ startDate: "2026-12-10" })], completions: [] }).counted).toBe(1);
    expect(tallyRange({ ...base, habits: [habit({ isActive: false })], completions: [] }).counted).toBe(0);
  });
  it("supports one-time commitments", () => {
    const h = habit({ id: "h2", daysOfWeek: [], oneTimeDate: "2026-12-08", isWorkout: false });
    expect(tallyRange({ ...base, habits: [h], completions: [done("2026-12-08", "completed", "h2")] })).toMatchObject({ counted: 1, completed: 1 });
  });
});
