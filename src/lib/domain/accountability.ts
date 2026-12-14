/**
 * Accountability math. Principles (ADR-007):
 *  - Only commitments actually scheduled for a day count.
 *  - Excused / rescheduled commitments and workout commitments on rest days leave the denominator.
 *  - Today counts only what is already completed (no penalty before the day is over).
 *  - No streak penalties.
 */
import { addDays, dateRange, weekdayOf, type DateKey } from "./dates";
import type { Habit, HabitCompletion, HabitSchedule, Pillar, RestDay } from "./types";

/** The schedule version in effect on a day (null if none). */
export function scheduleOn(habit: Habit, day: DateKey): HabitSchedule | null {
  if (habit.schedules?.length) return habit.schedules.find((s) => day >= s.from && (!s.to || day <= s.to)) ?? null;
  return { from: habit.startDate, to: null, daysOfWeek: habit.daysOfWeek, oneTimeDate: habit.oneTimeDate };
}

export function isScheduledOn(habit: Habit, day: DateKey): boolean {
  if (!habit.isActive) return false;
  if (day < habit.startDate) return false;
  if (habit.endDate && day > habit.endDate) return false;
  const s = scheduleOn(habit, day);
  if (!s) return false;
  if (s.oneTimeDate) return s.oneTimeDate === day;
  return s.daysOfWeek.includes(weekdayOf(day));
}

/**
 * New schedule history after an edit that takes effect on `effectiveFrom`.
 * Versions that start on/after effectiveFrom are replaced; the version in effect is closed the day before.
 */
export function applyScheduleChange(
  habit: Habit,
  next: { daysOfWeek: number[]; oneTimeDate: DateKey | null },
  effectiveFrom: DateKey,
): HabitSchedule[] {
  const history: HabitSchedule[] = habit.schedules?.length
    ? habit.schedules.map((s) => ({ ...s }))
    : [{ from: habit.startDate, to: null, daysOfWeek: habit.daysOfWeek, oneTimeDate: habit.oneTimeDate }];
  const kept = history
    .filter((s) => s.from < effectiveFrom)
    .map((s) => (s.to === null || s.to >= effectiveFrom ? { ...s, to: addDays(effectiveFrom, -1) } : s));
  return [...kept, { from: effectiveFrom, to: null, daysOfWeek: [...next.daysOfWeek].sort(), oneTimeDate: next.oneTimeDate }];
}

const sameDays = (a: number[], b: number[]) => a.length === b.length && [...a].sort().every((d, i) => d === [...b].sort()[i]);
export function scheduleChanged(habit: Habit, next: { daysOfWeek: number[]; oneTimeDate: DateKey | null }): boolean {
  return habit.oneTimeDate !== next.oneTimeDate || (!next.oneTimeDate && !sameDays(habit.daysOfWeek, next.daysOfWeek));
}

const DAY_ABBR = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function describeSchedule(days: number[], oneTimeDate: DateKey | null): string {
  if (oneTimeDate) return `Once · ${oneTimeDate}`;
  const sorted = [...days].sort();
  if (sorted.length === 7) return "Daily";
  if (sorted.join() === "1,2,3,4,5") return "Weekdays";
  if (sorted.join() === "0,6") return "Weekends";
  if (sorted.length === 0) return "Not scheduled";
  return [1, 2, 3, 4, 5, 6, 0].filter((d) => sorted.includes(d)).map((d) => DAY_ABBR[d]).join(" · ");
}

export interface DayItem {
  habit: Habit;
  completion: HabitCompletion | null;
  /** Rest day removes workout commitments from the denominator. */
  isRestDay: boolean;
}

export type CompletionIndex = Map<string, HabitCompletion>;

export function indexCompletions(completions: HabitCompletion[]): CompletionIndex {
  const idx: CompletionIndex = new Map();
  for (const c of completions) idx.set(`${c.habitId}|${c.date}`, c);
  return idx;
}

export function itemsForDay(
  habits: Habit[],
  idx: CompletionIndex,
  restDays: RestDay[],
  day: DateKey,
): DayItem[] {
  const isRest = restDays.some((r) => r.date === day);
  return habits
    .filter((h) => isScheduledOn(h, day))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((habit) => ({ habit, completion: idx.get(`${habit.id}|${day}`) ?? null, isRestDay: isRest && habit.isWorkout }));
}

export interface Tally {
  completed: number;
  /** Commitments that count toward the percentage. */
  counted: number;
  excused: number;
  missed: number;
}

export const emptyTally = (): Tally => ({ completed: 0, counted: 0, excused: 0, missed: 0 });

export function tallyDay(items: DayItem[], isToday: boolean): Tally {
  const t = emptyTally();
  for (const { completion, isRestDay } of items) {
    const status = completion?.status;
    if (isRestDay || status === "excused" || status === "rescheduled") {
      t.excused++;
      continue;
    }
    if (status === "completed") {
      t.completed++;
      t.counted++;
    } else if (!isToday) {
      t.missed++;
      t.counted++;
    }
  }
  return t;
}

export function pct(t: Tally): number | null {
  return t.counted === 0 ? null : Math.round((t.completed / t.counted) * 100);
}

export interface RangeOptions {
  habits: Habit[];
  completions: HabitCompletion[];
  restDays: RestDay[];
  from: DateKey;
  to: DateKey;
  today: DateKey;
  pillar?: Pillar;
  workoutsOnly?: boolean;
}

export function tallyRange(o: RangeOptions): Tally {
  const idx = indexCompletions(o.completions);
  const habits = o.habits.filter(
    (h) => (!o.pillar || h.pillar === o.pillar) && (!o.workoutsOnly || h.isWorkout),
  );
  const total = emptyTally();
  const end = o.to > o.today ? o.today : o.to;
  if (o.from > end) return total;
  for (const day of dateRange(o.from, end)) {
    const t = tallyDay(itemsForDay(habits, idx, o.restDays, day), day === o.today);
    total.completed += t.completed;
    total.counted += t.counted;
    total.excused += t.excused;
    total.missed += t.missed;
  }
  return total;
}

/** Daily completion series for charts (null = nothing scheduled / not counted yet). */
export function dailySeries(o: Omit<RangeOptions, "pillar" | "workoutsOnly">) {
  const idx = indexCompletions(o.completions);
  return dateRange(o.from, o.to).map((day) => {
    if (day > o.today) return { date: day, pct: null as number | null, completed: 0, counted: 0 };
    const t = tallyDay(itemsForDay(o.habits, idx, o.restDays, day), day === o.today);
    return { date: day, pct: pct(t), completed: t.completed, counted: t.counted };
  });
}

/** Trailing window ending today (inclusive), e.g. last 7 days. */
export function trailingWindow(today: DateKey, days: number): { from: DateKey; to: DateKey } {
  return { from: addDays(today, -(days - 1)), to: today };
}
