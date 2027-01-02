import { z } from "zod";
import { addDays, weekdayOf, type DateKey } from "./dates";

/**
 * Personal to-dos: things a client adds to their own day (migration 45). They aren't commitments and
 * never count toward Daily Execution. A to-do is either for one date or repeats on weekdays.
 */
export interface ClientTodo {
  id: string;
  clientId: string;
  title: string;
  scheduledTime: string | null;
  oneTimeDate: DateKey | null;
  daysOfWeek: number[];
  createdAt: string;
}

export interface TodoCheck { todoId: string; date: DateKey }

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export const todoSchema = z.object({
  id: z.uuid().optional(),
  title: z.string().trim().min(1, "Give it a name.").max(120, "Keep it under 120 characters."),
  scheduledTime: z.string().regex(HHMM, "Use a time like 15:30.").nullable(),
  /** "once": just `date`; "days": repeats on `daysOfWeek`. */
  repeat: z.enum(["once", "days"]),
  date: z.iso.date(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).default([]),
}).refine((t) => t.repeat === "once" || t.daysOfWeek.length > 0, { message: "Pick at least one day.", path: ["daysOfWeek"] });
export type TodoInput = z.input<typeof todoSchema>;

export function todoOn(t: Pick<ClientTodo, "oneTimeDate" | "daysOfWeek" | "createdAt">, day: DateKey): boolean {
  if (t.oneTimeDate) return t.oneTimeDate === day;
  // A repeating to-do starts the day it was added. createdAt is UTC, so allow one day earlier:
  // an evening add in the Americas is already "tomorrow" in UTC.
  return t.daysOfWeek.includes(weekdayOf(day)) && day >= addDays(t.createdAt.slice(0, 10), -1);
}

export function todosForDay(todos: ClientTodo[], checks: TodoCheck[], day: DateKey): { todo: ClientTodo; done: boolean }[] {
  const done = new Set(checks.filter((c) => c.date === day).map((c) => c.todoId));
  return todos.filter((t) => todoOn(t, day))
    .sort((a, b) => (a.scheduledTime ?? "99:99").localeCompare(b.scheduledTime ?? "99:99") || a.createdAt.localeCompare(b.createdAt))
    .map((todo) => ({ todo, done: done.has(todo.id) }));
}
