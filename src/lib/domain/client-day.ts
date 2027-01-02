import type { DayItem } from "./accountability";
import { addDays, hhmmToMinutes, type DateKey } from "./dates";
import type { ScheduledMeal } from "./nutrition";
import type { ClientTodo } from "./todos";
import type { PlannedWorkout } from "./workouts";
import { byTime, nextUpWithMeals } from "./routine";
import type { Habit } from "./types";

/**
 * One client's day as a single timeline for their mentor: commitments and plan meals in time order,
 * each with a status. Past days show what was done and missed; today shows what's next in the
 * client's own time zone; future days show the plan. Meals never count toward Daily Execution.
 */

export type DayStatus = "done" | "missed" | "late" | "next" | "later" | "excused" | "rest" | "planned";

export type DayRow =
  | { kind: "habit"; key: string; time: string | null; habit: Habit; status: DayStatus; value: string | null;
      /** For the workout commitment: the plan's workout that day, or null when none is assigned. */
      workout: PlannedWorkout | null }
  /** A workout in the plan on a day the routine has no workout commitment. */
  | { kind: "workout"; key: string; time: string | null; workout: PlannedWorkout; status: DayStatus }
  | { kind: "meal"; key: string; time: string; meal: ScheduledMeal; status: DayStatus }
  /** The client's own to-do: shown for context, never counted, never "missed". */
  | { kind: "todo"; key: string; time: string | null; todo: ClientTodo; status: "done" | "planned" };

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
  /** The plan's workout that day. */
  workout: PlannedWorkout | null;
  /** A workout was logged that day. */
  workoutLogged?: boolean;
  /** The client's own to-dos on `date`, with whether they ticked them. */
  todos?: { todo: ClientTodo; done: boolean }[];
}): ClientDay {
  const { date, today, nowMinutes, items, meals, workout } = input;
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
    return { kind: "habit", key: i.habit.id, time, habit: i.habit, status, value, workout: i.habit.isWorkout ? workout : null };
  });
  // The plan has a workout but the routine doesn't: show it anyway, at the usual workout time if there is one.
  if (workout && !items.some((i) => i.habit.isWorkout)) {
    const status: DayStatus = input.workoutLogged ? "done" : when === "future" ? "planned" : when === "past" ? "missed" : "later";
    habitRows.push({ kind: "workout", key: "plan-workout", time: null, workout, status });
  }

  const mealRows: DayRow[] = meals.map((m) => {
    let status: DayStatus;
    if (when === "future" || input.eaten === null) status = "planned";
    else if (eaten.has(m.index)) status = "done";
    else if (when === "past") status = "missed";
    else if (next?.kind === "meal" && next.index === m.index) status = "next";
    else status = passed(m.time) ? "late" : "later";
    return { kind: "meal", key: `meal-${m.index}`, time: m.time, meal: m, status };
  });

  const todoRows: DayRow[] = (input.todos ?? []).map(({ todo, done }) => ({ kind: "todo", key: `todo-${todo.id}`, time: todo.scheduledTime, todo, status: done ? "done" : "planned" }));

  // Timed rows in order, a commitment before a meal or to-do at the same minute; "anytime" rows last.
  const rank = (r: DayRow) => (r.time ? hhmmToMinutes(r.time) : 24 * 60 + 1) * 2 + (r.kind === "habit" || r.kind === "workout" ? 0 : 1);
  const rows = [...habitRows, ...mealRows, ...todoRows].map((r, i) => ({ r, i })).sort((a, b) => rank(a.r) - rank(b.r) || a.i - b.i).map(({ r }) => r);

  const counted = rows.filter((r) => r.kind === "habit" && r.status !== "excused" && r.status !== "rest");
  const nextRow = rows.find((r) => r.status === "next");
  return {
    date, when, rows,
    counts: {
      done: counted.filter((r) => r.status === "done").length,
      missed: counted.filter((r) => r.status === "missed").length,
      total: counted.length,
    },
    nextLabel: nextRow ? (nextRow.kind === "meal" ? nextRow.meal.name : nextRow.kind === "workout" ? nextRow.workout.name : nextRow.kind === "habit" ? nextRow.habit.title : null) : null,
    mealsKnown: input.eaten !== null,
  };
}
