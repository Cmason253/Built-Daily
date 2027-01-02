import { describe, expect, it } from "vitest";
import { buildClientDay } from "@/lib/domain/client-day";
import { todoOn, todoSchema, todosForDay, type ClientTodo } from "@/lib/domain/todos";

const t = (o: Partial<ClientTodo>): ClientTodo => ({ id: o.id ?? "a", clientId: "c", title: "Call Mom", scheduledTime: null, oneTimeDate: null, daysOfWeek: [], createdAt: "2027-01-04T18:00:00Z", ...o });

describe("personal to-dos", () => {
  it("a one-off shows on its date only", () => {
    const one = t({ oneTimeDate: "2027-01-05" });
    expect(todoOn(one, "2027-01-05")).toBe(true);
    expect(todoOn(one, "2027-01-06")).toBe(false);
  });

  it("a repeating one shows on its weekdays from the day it was added", () => {
    const rep = t({ daysOfWeek: [1, 3] }); // Mon, Wed; added Mon Jan 4
    expect(todoOn(rep, "2027-01-04")).toBe(true);
    expect(todoOn(rep, "2027-01-06")).toBe(true);
    expect(todoOn(rep, "2027-01-05")).toBe(false);
    expect(todoOn(rep, "2026-12-28")).toBe(false); // a Monday before it existed
  });

  it("sorts timed first, then untimed, and marks ticked ones done", () => {
    const list = todosForDay([t({ id: "x", oneTimeDate: "2027-01-05" }), t({ id: "y", oneTimeDate: "2027-01-05", scheduledTime: "15:30" })], [{ todoId: "x", date: "2027-01-05" }], "2027-01-05");
    expect(list.map((r) => [r.todo.id, r.done])).toEqual([["y", false], ["x", true]]);
  });

  it("requires a name and, when repeating, at least one day", () => {
    expect(todoSchema.safeParse({ title: " ", scheduledTime: null, repeat: "once", date: "2027-01-05" }).success).toBe(false);
    expect(todoSchema.safeParse({ title: "Gym bag", scheduledTime: null, repeat: "days", date: "2027-01-05", daysOfWeek: [] }).success).toBe(false);
    expect(todoSchema.safeParse({ title: "Gym bag", scheduledTime: "07:00", repeat: "days", date: "2027-01-05", daysOfWeek: [1] }).success).toBe(true);
  });

  it("shows on the mentor's day in time order but never counts", () => {
    const todo = t({ oneTimeDate: "2027-01-05", scheduledTime: "15:30" });
    const day = buildClientDay({ date: "2027-01-05", today: "2027-01-05", nowMinutes: 600, items: [], meals: [], eaten: null, workout: null, todos: [{ todo, done: false }] });
    expect(day.rows.map((r) => r.kind)).toEqual(["todo"]);
    expect(day.counts).toEqual({ done: 0, missed: 0, total: 0 });
    expect(day.nextLabel).toBeNull();
  });
});
