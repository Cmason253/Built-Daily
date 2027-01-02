import "server-only";
import type { Viewer } from "../auth/viewer";
import { getNow } from "../config/env";
import { addDays, toDateKey } from "../domain/dates";
import type { ClientTodo, TodoCheck } from "../domain/todos";
import { getRepository } from "../repo";
import { getTodoStore } from "../todos/store";
import { AccessDeniedError, canViewClient } from "./access";

export interface ClientTodosView {
  today: string;
  todos: ClientTodo[];
  /** Ticks from a week back onward: enough for the mentor's day steps and the client's today. */
  checks: TodoCheck[];
}

/** The client themself or their coach; anyone else gets "not found". */
export async function loadClientTodos(viewer: Viewer, clientId: string): Promise<ClientTodosView> {
  const repo = await getRepository();
  if (!(await canViewClient(viewer, clientId, repo))) throw new AccessDeniedError();
  const profile = await repo.getProfile(clientId);
  if (!profile) throw new AccessDeniedError();
  const today = toDateKey(getNow(), profile.timezone);
  const store = await getTodoStore();
  const [todos, checks] = await Promise.all([store.list(clientId), store.listChecks(clientId, addDays(today, -7))]);
  return { today, todos, checks };
}
