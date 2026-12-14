import { describe, expect, it } from "vitest";
import { applyScheduleChange, describeSchedule, isScheduledOn, scheduleChanged, tallyRange } from "@/lib/domain/accountability";
import type { Habit } from "@/lib/domain/types";

// 2026-12-07 is a Monday.
const habit: Habit = {
  id: "h1", clientId: "c1", title: "Read", description: null, pillar: "mind", completionType: "checkbox", targetValue: null, targetUnit: null,
  isWorkout: false, startDate: "2026-11-30", endDate: null, daysOfWeek: [1, 3, 5], oneTimeDate: null, isActive: true, sortOrder: 1,
};

describe("schedule history", () => {
  it("applies a change from the effective date and preserves the past", () => {
    const schedules = applyScheduleChange(habit, { daysOfWeek: [2, 4], oneTimeDate: null }, "2026-12-09");
    expect(schedules).toEqual([
      { from: "2026-11-30", to: "2026-12-08", daysOfWeek: [1, 3, 5], oneTimeDate: null },
      { from: "2026-12-09", to: null, daysOfWeek: [2, 4], oneTimeDate: null },
    ]);
    const edited = { ...habit, daysOfWeek: [2, 4], schedules };
    expect(isScheduledOn(edited, "2026-12-07")).toBe(true); // Monday, old schedule
    expect(isScheduledOn(edited, "2026-12-08")).toBe(false); // Tuesday, before change
    expect(isScheduledOn(edited, "2026-12-10")).toBe(true); // Thursday, new schedule
    expect(isScheduledOn(edited, "2026-12-11")).toBe(false); // Friday, dropped
  });

  it("past completion percentages do not change when the schedule changes", () => {
    const completions = [{ id: "x", habitId: "h1", clientId: "c1", date: "2026-12-07", status: "completed" as const, valueNumeric: null, textResponse: null, clientNote: null, updatedAt: "" }];
    const range = { completions, restDays: [], today: "2026-12-14", from: "2026-12-07", to: "2026-12-08" };
    const before = tallyRange({ habits: [habit], ...range });
    const edited = { ...habit, daysOfWeek: [2], schedules: applyScheduleChange(habit, { daysOfWeek: [2], oneTimeDate: null }, "2026-12-14") };
    expect(tallyRange({ habits: [edited], ...range })).toEqual(before);
  });

  it("a second edit on the same day replaces the first", () => {
    const once = applyScheduleChange(habit, { daysOfWeek: [2], oneTimeDate: null }, "2026-12-09");
    const twice = applyScheduleChange({ ...habit, schedules: once }, { daysOfWeek: [0], oneTimeDate: null }, "2026-12-09");
    expect(twice).toHaveLength(2);
    expect(twice[1].daysOfWeek).toEqual([0]);
  });

  it("restart leaves an unscheduled gap that is not counted as missed", () => {
    const ended = { ...habit, endDate: "2026-12-02" };
    let schedules = applyScheduleChange(ended, { daysOfWeek: [], oneTimeDate: null }, "2026-12-03");
    schedules = applyScheduleChange({ ...ended, schedules }, { daysOfWeek: [1, 3, 5], oneTimeDate: null }, "2026-12-09");
    const restarted = { ...habit, endDate: null, schedules };
    expect(isScheduledOn(restarted, "2026-12-07")).toBe(false); // Monday inside the gap
    expect(isScheduledOn(restarted, "2026-12-11")).toBe(true); // Friday after restart
  });

  it("detects real schedule changes only", () => {
    expect(scheduleChanged(habit, { daysOfWeek: [5, 3, 1], oneTimeDate: null })).toBe(false);
    expect(scheduleChanged(habit, { daysOfWeek: [1, 3], oneTimeDate: null })).toBe(true);
    expect(scheduleChanged(habit, { daysOfWeek: [], oneTimeDate: "2026-12-20" })).toBe(true);
  });

  it("describes schedules in plain language", () => {
    expect(describeSchedule([0, 1, 2, 3, 4, 5, 6], null)).toBe("Daily");
    expect(describeSchedule([5, 4, 3, 2, 1], null)).toBe("Weekdays");
    expect(describeSchedule([0, 1, 3], null)).toBe("Mon · Wed · Sun");
  });
});
