import type { DayItem } from "./accountability";
import { addDays, hhmmToMinutes, type DateKey } from "./dates";
import type { ScheduledMeal } from "./nutrition";
import { byTime, nextUpWithMeals } from "./routine";
import type { Habit } from "./types";

/**
 * One client's day as a single timeline for their mentor: commitments and plan meals in time order,
 * each with a status. Past days show what was done and missed; today shows what's next in the
 * client's own time zone; future days show the plan. Meals never count toward Daily Execution.
 */

export type DayStatus = "done" | "missed" | "late" | "next" | "later" | "excused" | "rest" | "planned";

export type DayRow =
  | { kind: "habit"; key: string; time: string | null; habit: Habit; status: DayStatus; value: string | null; workoutName: string | null }
  | { kind: "meal"; key: string; time: string; meal: ScheduledMeal; status: DayStatus };

export interface ClientDay {
  date: DateKey;
  when: "past" | "today" | "future";
  rows: DayRow[];
  counts: { done: number; missed: number; total: number };
  nextLabel: string | null;
  /** Whether meal ticks are known for this day (they're kept for the last 7 days only). */
  mealsKnown: boolean;
}

/** How far the mentor can step back and forward from today. */
export const DAY_BACK = 6;
export const DAY_AHEAD = 6;

export function clampDay(requested: string | undefined, today: DateKey): DateKey {
  if (!requested || !/^\d{4}-\d{2}-\d{2}$/.test(requested)) return today;
  const min = addDays(today, -DAY_BACK);
  const max = addDays(today, DAY_AHEAD);
  return (requested < min ? min : requested > max ? max : requested) as DateKey;
}

export function buildClientDay(input: {
  date: DateKey;
  today: DateKey;
  nowMinutes: number;
  items: DayItem[];
  meals: ScheduledMeal[];
  /** Meal indexes ticked on `date`; null when not known. */
  eaten: ReadonlySet<number> | null;
  workoutName: string | null;
}): ClientDay {
  const { date, today, nowMinutes, items, meals, workoutName } = input;
  const when = date < today ? "past" : date > today ? "future" : "today";
  const eaten = input.eaten ?? new Set<number>();
  const next = when === "today" ? nextUpWithMeals(items, meals, eaten, nowMinutes) : null;
  const passed = (time: string | null) => when === "today" && time !== null && hhmmToMinutes(time) < nowMinutes - 30;

  const habitRows: DayRow[] = [...items].sort((a, b) => byTime(a.habit, b.habit)).map((i) => {
    const s = i.completion?.status;
    const time = i.habit.scheduledTime ?? null;
    let status: DayStatus;
    if (i.isRestDay) status = "rest";
    else if (s === "completed") status = "done";
    else if (s === "excused" || s === "rescheduled") status = "excused";
    else if (when === "future") status = "planned";
    else if (when === "past" || s === "missed") status = "missed";
    else if (next?.kind === "item" && next.id === i.habit.id) status = "next";
    else status = passed(time) ? "late" : "later";
    const value = s === "completed" && i.completion?.valueNumeric != null ? `${i.completion.valueNumeric} ${i.habit.targetUnit ?? ""}`.trim() : null;
    return { kind: "habit", key: i.habit.id, time, habit: i.habit, status, value, workoutName: i.habit.isWorkout ? workoutName : null };
  });

  const mealRows: DayRow[] = meals.map((m) => {
    let status: DayStatus;
    if (when === "future" || input.eaten === null) status = "planned";
    else if (eaten.has(m.index)) status = "done";
    else if (when === "past") status = "missed";
    else if (next?.kind === "meal" && next.index === m.index) status = "next";
    else status = passed(m.time) ? "late" : "later";
    return { kind: "meal", key: `meal-${m.index}`, time: m.time, meal: m, status };
  });

  // Timed rows in order, a commitment before a meal at the same minute; "anytime" commitments last.
  const rank = (r: DayRow) => (r.time ? hhmmToMinutes(r.time) : 24 * 60 + 1) * 2 + (r.kind === "meal" ? 1 : 0);
  const rows = [...habitRows, ...mealRows].map((r, i) => ({ r, i })).sort((a, b) => rank(a.r) - rank(b.r) || a.i - b.i).map(({ r }) => r);

  const counted = rows.filter((r) => r.kind === "habit" && r.status !== "excused" && r.status !== "rest");
  const nextRow = rows.find((r) => r.status === "next");
  return {
    date, when, rows,
    counts: {
      done: counted.filter((r) => r.status === "done").length,
      missed: counted.filter((r) => r.status === "missed").length,
      total: counted.length,
    },
    nextLabel: nextRow ? (nextRow.kind === "meal" ? nextRow.meal.name : nextRow.habit.title) : null,
    mealsKnown: input.eaten !== null,
  };
}
