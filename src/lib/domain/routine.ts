/**
 * Daily execution timeline: commitments placed in the order of someone's day. Pure functions shared by
 * the client home, the mentor routine preview and the reminder job.
 */
import type { DayItem } from "./accountability";
import { hhmmToMinutes } from "./dates";
import type { DayBlock, Habit } from "./types";

export const DAY_BLOCKS: { key: DayBlock; label: string; line: string }[] = [
  { key: "morning", label: "Morning Routine", line: "Win the first hour" },
  { key: "work", label: "Work & Execution", line: "Do the work that moves you forward" },
  { key: "family", label: "Family & Personal Time", line: "Be present for the people who matter" },
  { key: "evening", label: "Evening Reset", line: "Close the day and set up tomorrow" },
];
export const DAY_BLOCK_LABELS: Record<DayBlock, string> = Object.fromEntries(DAY_BLOCKS.map((b) => [b.key, b.label])) as Record<DayBlock, string>;
export const isDayBlock = (v: unknown): v is DayBlock => DAY_BLOCKS.some((b) => b.key === v);

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
export const isHhmm = (v: unknown): v is string => typeof v === "string" && HHMM.test(v);

/** Explicit section wins; otherwise the time decides; no time and no section = anytime (null). */
export function blockFor(h: Pick<Habit, "dayBlock" | "scheduledTime">): DayBlock | null {
  if (h.dayBlock) return h.dayBlock;
  if (!h.scheduledTime) return null;
  const m = hhmmToMinutes(h.scheduledTime);
  if (m < 9 * 60) return "morning";
  if (m < 17 * 60) return "work";
  if (m < 20 * 60) return "family";
  return "evening";
}

/** "05:15" → "5:15 AM". */
export function formatHhmm(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

const sortKey = (h: Habit) => (h.scheduledTime ? hhmmToMinutes(h.scheduledTime) : 24 * 60 + h.sortOrder);
export const byTime = (a: Habit, b: Habit) => sortKey(a) - sortKey(b) || a.sortOrder - b.sortOrder;

const isOpen = (i: DayItem) => !i.isRestDay && !i.completion;

export interface TimelineSection<T extends { habit: Habit } = DayItem> {
  key: DayBlock | "anytime";
  label: string;
  line: string;
  items: T[];
}

/** Groups a day's items into the four sections (plus "Anytime" when needed), each in time order. */
export function buildTimeline<T extends { habit: Habit }>(items: T[]): TimelineSection<T>[] {
  const sorted = [...items].sort((a, b) => byTime(a.habit, b.habit));
  const sections: TimelineSection<T>[] = DAY_BLOCKS.map((b) => ({ key: b.key, label: b.label, line: b.line, items: sorted.filter((i) => blockFor(i.habit) === b.key) }));
  const anytime = sorted.filter((i) => blockFor(i.habit) === null);
  if (anytime.length) sections.push({ key: "anytime", label: "Anytime today", line: "No set time — fit these in", items: anytime });
  return sections;
}

export type TimelineRow<T, E> = { kind: "item"; item: T } | { kind: "extra"; extra: E };

/**
 * Adds timed extras (meals from the nutrition plan) into the timeline's sections, in time order.
 * A commitment and an extra at the same time: the commitment comes first. Empty sections stay empty.
 */
export function withExtras<T extends { habit: Habit }, E extends { time: string }>(sections: TimelineSection<T>[], extras: E[]): (Omit<TimelineSection<T>, "items"> & { rows: TimelineRow<T, E>[] })[] {
  return sections.map(({ items, ...sec }) => {
    const mine = extras.filter((e) => sec.key !== "anytime" && blockFor({ dayBlock: null, scheduledTime: e.time }) === sec.key);
    const rows: { at: number; order: number; row: TimelineRow<T, E> }[] = [
      ...items.map((item, n) => ({ at: item.habit.scheduledTime ? hhmmToMinutes(item.habit.scheduledTime) : 24 * 60 + n, order: 0, row: { kind: "item" as const, item } })),
      ...mine.map((extra) => ({ at: hhmmToMinutes(extra.time), order: 1, row: { kind: "extra" as const, extra } })),
    ];
    return { ...sec, rows: rows.sort((a, b) => a.at - b.at || a.order - b.order).map((r) => r.row) };
  });
}

/** Grace period: something planned for 6:00 is still "up next" at 6:20 if it isn't done. */
export const NEXT_GRACE_MINUTES = 30;

/**
 * The commitment to highlight: the earliest open, timed commitment at or after (now − grace) in the
 * client's local time. If every timed one has passed, the first open "anytime" one; otherwise none.
 */
export function nextUp(items: DayItem[], nowMinutes: number): string | null {
  const open = items.filter(isOpen);
  const timed = open.filter((i) => i.habit.scheduledTime).sort((a, b) => byTime(a.habit, b.habit));
  const next = timed.find((i) => hhmmToMinutes(i.habit.scheduledTime!) >= nowMinutes - NEXT_GRACE_MINUTES);
  if (next) return next.habit.id;
  return open.find((i) => !i.habit.scheduledTime)?.habit.id ?? null;
}

export type NextUp = { kind: "item"; id: string } | { kind: "meal"; index: number } | null;

/**
 * The same as nextUp, but meals on the timeline count too: whichever open commitment or meal not yet
 * eaten comes first from (now − grace) in the client's local time. A tie goes to the commitment.
 */
export function nextUpWithMeals(items: DayItem[], meals: { index: number; time: string }[], eaten: ReadonlySet<number>, nowMinutes: number): NextUp {
  const cutoff = nowMinutes - NEXT_GRACE_MINUTES;
  const item = items.filter(isOpen).filter((i) => i.habit.scheduledTime && hhmmToMinutes(i.habit.scheduledTime) >= cutoff)
    .sort((a, b) => byTime(a.habit, b.habit))[0];
  const meal = meals.filter((m) => !eaten.has(m.index) && hhmmToMinutes(m.time) >= cutoff)
    .sort((a, b) => hhmmToMinutes(a.time) - hhmmToMinutes(b.time))[0];
  if (meal && (!item || hhmmToMinutes(meal.time) < hhmmToMinutes(item.habit.scheduledTime!))) return { kind: "meal", index: meal.index };
  if (item) return { kind: "item", id: item.habit.id };
  const anytime = items.filter(isOpen).find((i) => !i.habit.scheduledTime);
  return anytime ? { kind: "item", id: anytime.habit.id } : null;
}

/** Reminder is due when local time is within [reminder, reminder + window). */
export function reminderDue(reminderTime: string, nowMinutes: number, windowMinutes = 15): boolean {
  const r = hhmmToMinutes(reminderTime);
  return nowMinutes >= r && nowMinutes < r + windowMinutes;
}
