import "server-only";
import { randomUUID } from "node:crypto";
import { dataMode, getNow } from "../config/env";
import type { ClientTodo, TodoCheck } from "../domain/todos";
import { createSupabaseServerClient } from "../supabase/server";

/**
 * Personal to-dos (migration 45). Supabase runs as the signed-in user, so RLS is the final word: the
 * client writes and ticks their own; they and their coach read them. The demo store relies on the
 * DAL/actions, which check access first.
 */
export interface TodoStore {
  list(clientId: string): Promise<ClientTodo[]>;
  get(id: string): Promise<ClientTodo | null>;
  save(t: Omit<ClientTodo, "id" | "createdAt"> & { id?: string }): Promise<string>;
  remove(id: string): Promise<void>;
  listChecks(clientId: string, from: string): Promise<TodoCheck[]>;
  setCheck(clientId: string, todoId: string, date: string, done: boolean): Promise<void>;
}

export async function getTodoStore(): Promise<TodoStore> {
  return dataMode() === "supabase" ? supabaseTodoStore() : demoTodoStore();
}

/* ---------------------------------- demo ---------------------------------- */

interface DemoTodos { todos: ClientTodo[]; checks: (TodoCheck & { clientId: string })[] }
const g = globalThis as unknown as { __bdTodos?: DemoTodos };
const demo = () => (g.__bdTodos ??= { todos: [], checks: [] });

function demoTodoStore(): TodoStore {
  const d = demo();
  return {
    async list(clientId) { return d.todos.filter((t) => t.clientId === clientId).map((t) => ({ ...t, daysOfWeek: [...t.daysOfWeek] })); },
    async get(id) { const t = d.todos.find((x) => x.id === id); return t ? { ...t } : null; },
    async save(t) {
      const cur = t.id ? d.todos.find((x) => x.id === t.id) : undefined;
      if (cur) { Object.assign(cur, { ...t, id: cur.id, createdAt: cur.createdAt }); return cur.id; }
      const id = randomUUID();
      d.todos.push({ ...t, id, createdAt: getNow().toISOString() });
      return id;
    },
    async remove(id) { d.todos = d.todos.filter((t) => t.id !== id); d.checks = d.checks.filter((c) => c.todoId !== id); },
    async listChecks(clientId, from) { return d.checks.filter((c) => c.clientId === clientId && c.date >= from).map(({ todoId, date }) => ({ todoId, date })); },
    async setCheck(clientId, todoId, date, done) {
      d.checks = d.checks.filter((c) => !(c.todoId === todoId && c.date === date));
      if (done) d.checks.push({ clientId, todoId, date });
    },
  };
}

/* -------------------------------- supabase -------------------------------- */

type Row = { id: string; client_id: string; title: string; scheduled_time: string | null; one_time_date: string | null; days_of_week: number[] | null; created_at: string };
const fromRow = (r: Row): ClientTodo => ({
  id: r.id, clientId: r.client_id, title: r.title, scheduledTime: r.scheduled_time, oneTimeDate: r.one_time_date, daysOfWeek: r.days_of_week ?? [], createdAt: r.created_at,
});
const COLS = "id, client_id, title, scheduled_time, one_time_date, days_of_week, created_at";

async function supabaseTodoStore(): Promise<TodoStore> {
  const sb = await createSupabaseServerClient();
  const check = <T>(r: { data: T; error: { message: string } | null }, what: string): T => {
    if (r.error) throw new Error(`todo store: ${what} failed`); // never include row data
    return r.data;
  };
  return {
    async list(clientId) {
      return ((check(await sb.from("client_todos").select(COLS).eq("client_id", clientId).order("created_at"), "list todos") ?? []) as Row[]).map(fromRow);
    },
    async get(id) {
      const r = check(await sb.from("client_todos").select(COLS).eq("id", id).maybeSingle(), "get todo") as Row | null;
      return r ? fromRow(r) : null;
    },
    async save(t) {
      const row = { client_id: t.clientId, title: t.title, scheduled_time: t.scheduledTime, one_time_date: t.oneTimeDate, days_of_week: t.daysOfWeek };
      if (t.id) { check(await sb.from("client_todos").update(row).eq("id", t.id), "update todo"); return t.id; }
      const r = check(await sb.from("client_todos").insert(row).select("id").single(), "add todo") as { id: string };
      return r.id;
    },
    async remove(id) { check(await sb.from("client_todos").delete().eq("id", id), "delete todo"); },
    async listChecks(clientId, from) {
      const rows = (check(await sb.from("client_todo_checks").select("todo_id, check_date").eq("client_id", clientId).gte("check_date", from), "list todo checks") ?? []) as { todo_id: string; check_date: string }[];
      return rows.map((r) => ({ todoId: r.todo_id, date: r.check_date }));
    },
    async setCheck(clientId, todoId, date, done) {
      if (done) check(await sb.from("client_todo_checks").upsert({ client_id: clientId, todo_id: todoId, check_date: date }, { onConflict: "todo_id,check_date", ignoreDuplicates: true }), "tick todo");
      else check(await sb.from("client_todo_checks").delete().eq("todo_id", todoId).eq("check_date", date), "untick todo");
    },
  };
}
