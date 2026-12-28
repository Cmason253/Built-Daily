import { describe, expect, it } from "vitest";
import type { DayItem } from "@/lib/domain/accountability";
import { blockFor, buildTimeline, formatHhmm, withExtras, isHhmm, nextUp, nextUpWithMeals, reminderDue } from "@/lib/domain/routine";
import type { Habit } from "@/lib/domain/types";

const habit = (id: string, over: Partial<Habit> = {}): Habit => ({
  id, clientId: "c", title: id, description: null, pillar: "mind", completionType: "checkbox", targetValue: null, targetUnit: null,
  isWorkout: false, startDate: "2026-01-01", endDate: null, daysOfWeek: [0, 1, 2, 3, 4, 5, 6], oneTimeDate: null, isActive: true, sortOrder: 0, ...over,
});
const item = (h: Habit, done = false): DayItem => ({ habit: h, isRestDay: false, completion: done ? { id: "x", habitId: h.id, clientId: "c", date: "2026-12-16", status: "completed", valueNumeric: null, valueText: null, completedAt: "" } as never : null });

describe("daily timeline", () => {
  it("places commitments by explicit section, else by time, else anytime", () => {
    expect(blockFor({ dayBlock: "family", scheduledTime: "06:00" })).toBe("family");
    expect(blockFor({ scheduledTime: "05:15" })).toBe("morning");
    expect(blockFor({ scheduledTime: "09:00" })).toBe("work");
    expect(blockFor({ scheduledTime: "17:30" })).toBe("family");
    expect(blockFor({ scheduledTime: "21:00" })).toBe("evening");
    expect(blockFor({})).toBeNull();
  });

  it("orders each section by time and adds Anytime only when needed", () => {
    const s = buildTimeline([item(habit("b", { scheduledTime: "05:30" })), item(habit("a", { scheduledTime: "05:15" })), item(habit("w", { scheduledTime: "10:00" }))]);
    expect(s.map((x) => x.key)).toEqual(["morning", "work", "family", "evening"]);
    expect(s[0].items.map((i) => i.habit.id)).toEqual(["a", "b"]);
    expect(buildTimeline([item(habit("z"))]).at(-1)?.key).toBe("anytime");
  });

  it("highlights the next open commitment, with a 30-minute grace", () => {
    const items = [item(habit("wake", { scheduledTime: "05:15" }), true), item(habit("pray", { scheduledTime: "05:20" })), item(habit("eat", { scheduledTime: "05:30" })), item(habit("read"))];
    expect(nextUp(items, 5 * 60)).toBe("pray");
    expect(nextUp(items, 5 * 60 + 45)).toBe("pray"); // 25 min late, still up next
    expect(nextUp(items, 6 * 60 + 5)).toBe("read"); // timed ones passed → first anytime
    expect(nextUp([item(habit("x", { scheduledTime: "05:00" }), true)], 0)).toBeNull();
  });

  it("formats and validates times; reminders fire inside their window only", () => {
    expect(formatHhmm("05:15")).toBe("5:15 AM");
    expect(formatHhmm("12:00")).toBe("12:00 PM");
    expect(formatHhmm("00:05")).toBe("12:05 AM");
    expect(isHhmm("21:30")).toBe(true);
    expect(isHhmm("24:00")).toBe(false);
    expect(reminderDue("06:00", 6 * 60)).toBe(true);
    expect(reminderDue("06:00", 6 * 60 + 15)).toBe(false);
    expect(reminderDue("06:00", 5 * 60 + 59)).toBe(false);
  });
});

describe("commitment reminder job", () => {
  it("sends once per commitment per day, never in Off, records only in Preview", async () => {
    const { runCommitmentReminders } = await import("@/server/automations/commitment-reminders");
    const { demoDb } = await import("@/lib/repo/demo");
    const { DEMO_IDS } = await import("@/lib/demo/seed");
    const { minutesOfDay, toDateKey } = await import("@/lib/domain/dates");
    const db = demoDb();
    const now = new Date();
    const marcus = db.profiles.find((p) => p.id === DEMO_IDS.marcus)!;
    const m = minutesOfDay(now, marcus.timezone);
    const hhmm = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    const habit = db.habits.find((h) => h.clientId === DEMO_IDS.marcus && h.title === "Morning routine")!;
    habit.reminderTime = hhmm;
    const today = toDateKey(now, marcus.timezone);
    db.completions = db.completions.filter((c) => !(c.habitId === habit.id && c.date === today));

    const claims = new Set<string>();
    const finished: string[] = [];
    let mode: "off" | "preview" | "live" = "off";
    const store = {
      getDeliveryMode: async () => mode,
      listRules: async () => [{ key: "event_commitment_reminder", enabled: true, config: {} }],
      claim: async (i: { idempotencyKey: string }) => (claims.has(i.idempotencyKey) ? null : (claims.add(i.idempotencyKey), i.idempotencyKey)),
      finish: async (_id: string, status: string) => { finished.push(status); },
    } as never;

    expect((await runCommitmentReminders(now, store)).due).toBe(0);
    mode = "preview";
    const first = await runCommitmentReminders(now, store);
    expect(first.previewed).toBeGreaterThanOrEqual(1);
    expect(claims.has(`commitment_reminder:${habit.id}:${today}`)).toBe(true);
    const again = await runCommitmentReminders(now, store);
    expect(again.previewed).toBe(0);
    expect(again.alreadySent).toBe(first.previewed);
    expect(finished.every((s) => s === "preview")).toBe(true);
  });
});

describe("timeline with meals", () => {
  it("puts meals in the right section, in time order, after a commitment at the same time", () => {
    const secs = buildTimeline([item(habit("wake", { scheduledTime: "05:30" })), item(habit("work", { scheduledTime: "07:30" })), item(habit("any"))]);
    const out = withExtras(secs, [{ time: "07:30", name: "Breakfast" }, { time: "12:00", name: "Lunch" }, { time: "06:00", name: "Shake" }]);
    const morning = out.find((s) => s.key === "morning")!;
    expect(morning.rows.map((r) => (r.kind === "item" ? r.item.habit.id : r.extra.name))).toEqual(["wake", "Shake", "work", "Breakfast"]);
    expect(out.find((s) => s.key === "work")!.rows.map((r) => r.kind)).toEqual(["extra"]);
    expect(out.find((s) => s.key === "anytime")!.rows).toHaveLength(1);
  });
});

describe("nextUpWithMeals", () => {
  const items = [item(habit("mit", { scheduledTime: "09:00" })), item(habit("walk", { scheduledTime: "13:15" })), item(habit("read"))];
  const meals = [{ index: 0, time: "07:30" }, { index: 1, time: "12:00" }, { index: 2, time: "15:00" }];
  it("highlights lunch at 10:53 instead of the 1:15 walk", () => {
    expect(nextUpWithMeals(items, meals, new Set(), 10 * 60 + 53)).toEqual({ kind: "meal", index: 1 });
  });
  it("skips a meal already checked off", () => {
    expect(nextUpWithMeals(items, meals, new Set([1]), 10 * 60 + 53)).toEqual({ kind: "item", id: "walk" });
  });
  it("prefers the commitment on a tie and keeps the grace period", () => {
    expect(nextUpWithMeals([item(habit("w", { scheduledTime: "12:00" }))], meals, new Set(), 11 * 60)).toEqual({ kind: "item", id: "w" });
    expect(nextUpWithMeals([], meals, new Set(), 12 * 60 + 20)).toEqual({ kind: "meal", index: 1 });
  });
  it("falls back to an anytime commitment, then nothing", () => {
    expect(nextUpWithMeals(items, meals, new Set(), 16 * 60)).toEqual({ kind: "item", id: "read" });
    expect(nextUpWithMeals([], meals, new Set(), 16 * 60)).toBeNull();
  });
});
