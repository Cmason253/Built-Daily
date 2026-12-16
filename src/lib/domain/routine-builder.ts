/**
 * Daily Routine Builder: a mentor edits a *draft* of a client's whole week, then publishes it from a
 * chosen date. Pure functions only — the server actions load data, call these, and write the result.
 *
 * History rule: completions are never touched. Publishing from a future date ends changed commitments
 * the day before and starts the new version on that date, so past days keep exactly what was planned.
 */
import { applyScheduleChange, describeSchedule, scheduleChanged } from "./accountability";
import { addDays, hhmmToMinutes, type DateKey } from "./dates";
import { blockFor, byTime } from "./routine";
import type { CompletionType, DayBlock, Habit, Pillar } from "./types";

export interface RoutineItem {
  /** Stable id inside the draft (not a database id). */
  key: string;
  /** The live commitment this item edits; null = new. */
  sourceHabitId: string | null;
  title: string;
  description: string | null;
  pillar: Pillar;
  /** "HH:MM" or null (anytime). */
  scheduledTime: string | null;
  dayBlock: DayBlock | null;
  /** 0 = Sunday … 6 = Saturday. Empty when oneTimeDate is set. */
  daysOfWeek: number[];
  oneTimeDate: DateKey | null;
  reminder: boolean;
  clientCanAdjust: boolean;
  completionType: CompletionType;
  targetValue: number | null;
  targetUnit: string | null;
  isWorkout: boolean;
}

export type RoutineSource = "manual" | "template" | "ai";

export interface RoutineDraft {
  clientId: string;
  items: RoutineItem[];
  effectiveFrom: DateKey;
  source: RoutineSource;
  templateName: string | null;
  aiInstructions: string | null;
  updatedAt: string;
}

export type TemplateKind = "weekday" | "weekend" | "business_owner" | "working_parent" | "fitness" | "custom";
export const TEMPLATE_KIND_LABELS: Record<TemplateKind, string> = {
  weekday: "Weekday", weekend: "Weekend", business_owner: "Business owner", working_parent: "Working parent", fitness: "Fitness-focused", custom: "Custom",
};

export type TemplateItem = Omit<RoutineItem, "key" | "sourceHabitId" | "oneTimeDate">;

export interface RoutineTemplate {
  id: string;
  name: string;
  description: string | null;
  kind: TemplateKind;
  isStarter: boolean;
  createdBy: string | null;
  items: TemplateItem[];
}

export const MAX_ROUTINE_ITEMS = 60;
export const MAX_EFFECTIVE_DAYS_AHEAD = 90;
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const uniqDays = (d: number[]) => [...new Set(d)].filter((x) => x >= 0 && x <= 6).sort((a, b) => a - b);

/* ------------------------------ building drafts ------------------------------ */

/** The client's live routine as editable items: commitments still running today or later. */
export function draftItemsFromHabits(habits: Habit[], today: DateKey, newKey: () => string): RoutineItem[] {
  return habits
    .filter((h) => h.isActive && (!h.endDate || h.endDate >= today) && (!h.oneTimeDate || h.oneTimeDate >= today))
    .filter((h) => h.oneTimeDate || h.daysOfWeek.length > 0)
    .sort(byTime)
    .map((h) => ({
      key: newKey(),
      sourceHabitId: h.id,
      title: h.title,
      description: h.description,
      pillar: h.pillar,
      scheduledTime: h.scheduledTime ?? null,
      dayBlock: h.dayBlock ?? null,
      daysOfWeek: h.oneTimeDate ? [] : uniqDays(h.daysOfWeek),
      oneTimeDate: h.oneTimeDate,
      reminder: !!h.reminderTime,
      clientCanAdjust: !!h.clientCanAdjust,
      completionType: h.completionType,
      targetValue: h.targetValue,
      targetUnit: h.targetUnit,
      isWorkout: h.isWorkout,
    }));
}

/** Copies template items into a draft. The copy is independent: editing it never changes the template. */
export function itemsFromTemplate(t: Pick<RoutineTemplate, "items">, newKey: () => string): RoutineItem[] {
  return t.items.map((i) => ({ ...structuredClone(i), daysOfWeek: uniqDays(i.daysOfWeek), key: newKey(), sourceHabitId: null, oneTimeDate: null }));
}

/** Template snapshot of a draft (one-time items are dated, so they don't belong in a template). */
export function templateItemsFromDraft(items: RoutineItem[]): TemplateItem[] {
  return items.filter((i) => !i.oneTimeDate && i.daysOfWeek.length).map(({ key: _k, sourceHabitId: _s, oneTimeDate: _o, ...rest }) => {
    void _k; void _s; void _o;
    return structuredClone(rest);
  });
}

/**
 * Applies a template to a draft. "replace" swaps the routine for the template; existing items are
 * dropped (on publish they end the day before the effective date). "add" keeps what's there.
 */
export function applyTemplate(items: RoutineItem[], t: Pick<RoutineTemplate, "items">, mode: "replace" | "add", newKey: () => string): RoutineItem[] {
  const added = itemsFromTemplate(t, newKey);
  return mode === "replace" ? added : [...items, ...added];
}

/* ------------------------------ editing a draft ------------------------------ */

/** Items that appear on a weekday, in time order. */
export function itemsOnWeekday(items: RoutineItem[], weekday: number): RoutineItem[] {
  return items.filter((i) => !i.oneTimeDate && i.daysOfWeek.includes(weekday)).sort(itemOrder);
}

/** One-time items, by date then time. */
export function oneTimeItems(items: RoutineItem[]): RoutineItem[] {
  return items.filter((i) => i.oneTimeDate).sort((a, b) => a.oneTimeDate!.localeCompare(b.oneTimeDate!) || itemOrder(a, b));
}

const minutes = (i: Pick<RoutineItem, "scheduledTime">) => (i.scheduledTime ? hhmmToMinutes(i.scheduledTime) : 24 * 60);
export const itemOrder = (a: RoutineItem, b: RoutineItem) => minutes(a) - minutes(b) || a.title.localeCompare(b.title);

/**
 * "Edit only Tuesday": an item that runs on several days is split so Tuesday gets its own copy.
 * Returns the new items and the key of the Tuesday-only item.
 */
export function splitForWeekday(items: RoutineItem[], key: string, weekday: number, newKey: () => string): { items: RoutineItem[]; key: string } {
  const item = items.find((i) => i.key === key);
  if (!item || item.oneTimeDate || !item.daysOfWeek.includes(weekday) || item.daysOfWeek.length === 1) return { items, key };
  const copy: RoutineItem = { ...structuredClone(item), key: newKey(), sourceHabitId: null, daysOfWeek: [weekday] };
  return { items: [...items.map((i) => (i.key === key ? { ...i, daysOfWeek: i.daysOfWeek.filter((d) => d !== weekday) } : i)), copy], key: copy.key };
}

/**
 * "Copy Monday to Tue–Fri": each target day ends up with exactly Monday's routine. Items already on
 * Monday gain the target days; items only on a target day lose that day (and disappear if no days remain).
 */
export function copyWeekday(items: RoutineItem[], from: number, to: number[]): RoutineItem[] {
  const targets = uniqDays(to).filter((d) => d !== from);
  if (!targets.length) return items;
  return items
    .map((i) => {
      if (i.oneTimeDate) return i;
      if (i.daysOfWeek.includes(from)) return { ...i, daysOfWeek: uniqDays([...i.daysOfWeek, ...targets]) };
      return { ...i, daysOfWeek: i.daysOfWeek.filter((d) => !targets.includes(d)) };
    })
    .filter((i) => i.oneTimeDate || i.daysOfWeek.length > 0);
}

const toHhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const clampMin = (m: number) => Math.min(23 * 60 + 55, Math.max(0, m));

/** Time for an item dropped between two neighbours (either may be missing). Null when nothing to go on. */
export function timeBetween(prev: string | null, next: string | null): string | null {
  const p = prev ? hhmmToMinutes(prev) : null;
  const n = next ? hhmmToMinutes(next) : null;
  if (p !== null && n !== null) {
    if (n - p >= 10) return toHhmm(clampMin(Math.round((p + n) / 2 / 5) * 5));
    return toHhmm(clampMin(p + Math.max(0, Math.floor((n - p) / 2))));
  }
  if (p !== null) return toHhmm(clampMin(p + 30));
  if (n !== null) return toHhmm(clampMin(n - 30));
  return null;
}

/**
 * Drag-and-drop on one weekday: moves `key` to `toIndex` in that day's time-ordered list and gives it a
 * time between its new neighbours. The section is then derived from the time. Applies to every day the
 * item is on (split it first to move just one day).
 */
export function moveOnWeekday(items: RoutineItem[], weekday: number, key: string, toIndex: number): RoutineItem[] {
  const day = itemsOnWeekday(items, weekday);
  const from = day.findIndex((i) => i.key === key);
  if (from < 0) return items;
  const order = day.filter((i) => i.key !== key);
  const at = Math.max(0, Math.min(order.length, toIndex));
  const prev = order[at - 1]?.scheduledTime ?? null;
  const next = order[at]?.scheduledTime ?? null;
  if (at === from) return items;
  const time = timeBetween(prev, next);
  if (!time) return items;
  return items.map((i) => (i.key === key ? { ...i, scheduledTime: time, dayBlock: null, reminder: i.reminder } : i));
}

/* ------------------------------ checking a draft ------------------------------ */

/** Problems that block publishing, as plain sentences. */
export function validateDraft(items: RoutineItem[], effectiveFrom: DateKey, today: DateKey, opts: { faithAllowed: boolean }): string[] {
  const errs: string[] = [];
  if (effectiveFrom < today) errs.push("The start date can't be in the past.");
  if (effectiveFrom > addDays(today, MAX_EFFECTIVE_DAYS_AHEAD)) errs.push(`Pick a start date within ${MAX_EFFECTIVE_DAYS_AHEAD} days.`);
  if (items.length > MAX_ROUTINE_ITEMS) errs.push(`A routine can have at most ${MAX_ROUTINE_ITEMS} commitments.`);
  for (const i of items) {
    if (i.title.trim().length < 2) errs.push("Every commitment needs a title.");
    if (!i.oneTimeDate && i.daysOfWeek.length === 0) errs.push(`"${i.title}" isn't on any day.`);
    if (i.oneTimeDate && i.oneTimeDate < effectiveFrom) errs.push(`"${i.title}" is dated before the start date.`);
    if (i.reminder && !i.scheduledTime) errs.push(`"${i.title}" needs a time to send a reminder.`);
    if (i.pillar === "faith" && !opts.faithAllowed) errs.push(`"${i.title}": faith commitments are only for clients who asked for them.`);
  }
  return [...new Set(errs)];
}

/* --------------------------------- publishing -------------------------------- */

export interface PublishFields {
  title: string;
  description: string | null;
  pillar: Pillar;
  completionType: CompletionType;
  targetValue: number | null;
  targetUnit: string | null;
  isWorkout: boolean;
  scheduledTime: string | null;
  dayBlock: DayBlock | null;
  reminderTime: string | null;
  clientCanAdjust: boolean;
}

export interface PublishPlan {
  creates: (PublishFields & { startDate: DateKey; daysOfWeek: number[]; oneTimeDate: DateKey | null })[];
  updates: { habitId: string; fields: PublishFields & { endDate: DateKey | null }; schedules?: Habit["schedules"] }[];
  /** endDate null = remove entirely (it never started and has no history). */
  ends: { habitId: string; endDate: DateKey | null }[];
  summary: { added: string[]; changed: string[]; removed: string[]; unchanged: number };
}

export function fieldsOf(i: RoutineItem): PublishFields {
  const ct = i.completionType;
  return {
    title: i.title.trim(),
    description: i.description?.trim() || null,
    pillar: i.pillar,
    completionType: ct,
    targetValue: ct === "checkbox" || ct === "text" ? null : i.targetValue,
    targetUnit: ct === "duration" ? "min" : ct === "number" ? i.targetUnit : null,
    isWorkout: i.pillar === "body" && i.isWorkout,
    scheduledTime: i.scheduledTime,
    dayBlock: i.dayBlock,
    reminderTime: i.reminder && i.scheduledTime ? i.scheduledTime : null,
    clientCanAdjust: i.clientCanAdjust,
  };
}

function fieldsDiffer(h: Habit, f: PublishFields): boolean {
  return (
    h.title !== f.title || (h.description ?? null) !== f.description || h.pillar !== f.pillar ||
    h.completionType !== f.completionType || (h.targetValue ?? null) !== f.targetValue || (h.targetUnit ?? null) !== f.targetUnit ||
    h.isWorkout !== f.isWorkout || (h.scheduledTime ?? null) !== f.scheduledTime || (h.dayBlock ?? null) !== f.dayBlock ||
    (h.reminderTime ?? null) !== f.reminderTime || !!h.clientCanAdjust !== f.clientCanAdjust
  );
}

/**
 * What publishing the draft from `effectiveFrom` does to the client's live commitments.
 * `hasHistory` holds ids of commitments with at least one completion record.
 */
export function planPublish(habits: Habit[], items: RoutineItem[], effectiveFrom: DateKey, today: DateKey, hasHistory: Set<string>): PublishPlan {
  const D = effectiveFrom;
  const live = habits.filter((h) => h.isActive && (!h.endDate || h.endDate >= D));
  const byId = new Map(live.map((h) => [h.id, h]));
  const plan: PublishPlan = { creates: [], updates: [], ends: [], summary: { added: [], changed: [], removed: [], unchanged: 0 } };
  const used = new Set<string>();

  const endHabit = (h: Habit) => {
    if (h.startDate >= D && !hasHistory.has(h.id)) plan.ends.push({ habitId: h.id, endDate: null });
    else plan.ends.push({ habitId: h.id, endDate: addDays(D, -1) < h.startDate ? h.startDate : addDays(D, -1) });
  };
  const create = (i: RoutineItem) => {
    const oneTime = i.oneTimeDate;
    plan.creates.push({ ...fieldsOf(i), startDate: oneTime && oneTime < D ? oneTime : D, daysOfWeek: oneTime ? [] : uniqDays(i.daysOfWeek), oneTimeDate: oneTime });
  };

  for (const i of items) {
    const h = i.sourceHabitId ? byId.get(i.sourceHabitId) : undefined;
    if (!h || used.has(h.id)) {
      create(i);
      plan.summary.added.push(i.title.trim());
      continue;
    }
    used.add(h.id);
    const f = fieldsOf(i);
    const next = { daysOfWeek: i.oneTimeDate ? [] : uniqDays(i.daysOfWeek), oneTimeDate: i.oneTimeDate };
    const fChanged = fieldsDiffer(h, f);
    const sChanged = scheduleChanged(h, next);
    const endingSoon = h.endDate !== null; // republishing a commitment that was set to end keeps it going
    if (!fChanged && !sChanged && !endingSoon) {
      plan.summary.unchanged++;
      continue;
    }
    plan.summary.changed.push(f.title);
    if (h.startDate >= D) {
      // Hasn't started by the effective date: rewrite it freely.
      plan.updates.push({ habitId: h.id, fields: { ...f, endDate: null }, schedules: sChanged ? [{ from: h.startDate, to: null, ...next }] : undefined });
    } else if (fChanged && D > today) {
      // Future change to how it looks: keep the old version until the day before, start a new one on D.
      endHabit(h);
      create(i);
    } else {
      plan.updates.push({ habitId: h.id, fields: { ...f, endDate: null }, schedules: sChanged ? applyScheduleChange(h, next, D) : undefined });
    }
  }

  for (const h of live) {
    if (used.has(h.id)) continue;
    if (h.oneTimeDate && h.oneTimeDate < D) continue; // already done before the change
    endHabit(h);
    plan.summary.removed.push(h.title);
  }
  return plan;
}

/* ---------------------------------- display ---------------------------------- */

export function describeItemDays(i: Pick<RoutineItem, "daysOfWeek" | "oneTimeDate">): string {
  return describeSchedule(i.daysOfWeek, i.oneTimeDate);
}

/** Section for an item (explicit section wins; otherwise from its time). */
export const itemBlock = (i: RoutineItem) => blockFor({ dayBlock: i.dayBlock, scheduledTime: i.scheduledTime });
