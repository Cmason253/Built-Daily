import "server-only";
import { notFound } from "next/navigation";
import { requireStaff, type Viewer } from "../auth/viewer";
import { getRepository } from "../repo";
import type { Message } from "../domain/types";
import { AccessDeniedError, assertCanCoachClient, coachableClientIds } from "./access";

export interface InboxRow {
  clientId: string;
  name: string;
  avatarUrl: string | null;
  unread: number;
  last: { body: string; fromClient: boolean; createdAt: string } | null;
}

/** Unread messages from the viewer's clients (menu badge). */
export async function inboxUnreadCount(viewer: Viewer): Promise<number> {
  const repo = await getRepository();
  const ids = await coachableClientIds(viewer, repo);
  if (!ids.length) return 0;
  return (await repo.messageSummaries(ids)).reduce((n, s) => n + s.unreadFromClient, 0);
}

/** Every client the viewer coaches, unread first, then most recent conversation. */
export async function loadInbox(): Promise<InboxRow[]> {
  const viewer = await requireStaff();
  const repo = await getRepository();
  const ids = await coachableClientIds(viewer, repo);
  const [summaries, profiles] = await Promise.all([repo.messageSummaries(ids), Promise.all(ids.map((id) => repo.getProfile(id)))]);
  const names = new Map(profiles.filter((p) => p).map((p) => [p!.id, p!.fullName]));
  const photos = new Map(profiles.filter((p) => p).map((p) => [p!.id, p!.avatarUrl]));
  return summaries
    .filter((s) => names.has(s.clientId))
    .map((s) => ({
      clientId: s.clientId, name: names.get(s.clientId)!, avatarUrl: photos.get(s.clientId) ?? null, unread: s.unreadFromClient,
      last: s.last ? { body: s.last.body, fromClient: s.last.senderId === s.clientId, createdAt: s.last.createdAt } : null,
    }))
    .sort((a, b) => Number(b.unread > 0) - Number(a.unread > 0)
      || (b.last?.createdAt ?? "").localeCompare(a.last?.createdAt ?? "")
      || a.name.localeCompare(b.name));
}

export interface ThreadView {
  clientId: string;
  name: string;
  firstName: string;
  avatarUrl: string | null;
  timezone: string;
  messages: (Message & { fromClient: boolean })[];
  unread: number;
}

/** One client's conversation, oldest first. Coaches only; anyone else gets "not found". */
export async function loadThread(clientId: string): Promise<ThreadView> {
  const viewer = await requireStaff();
  const repo = await getRepository();
  try {
    await assertCanCoachClient(viewer, clientId, repo);
  } catch (e) {
    if (e instanceof AccessDeniedError) notFound();
    throw e;
  }
  const [data] = await repo.loadClients([clientId], { includePrivateNotes: false, includePayments: false });
  const messages = [...data.messages].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((m) => ({ ...m, fromClient: m.senderId === clientId }));
  return {
    clientId, name: data.profile.fullName, firstName: data.profile.preferredName ?? data.profile.fullName.split(" ")[0], avatarUrl: data.profile.avatarUrl,
    timezone: viewer.profile.timezone, messages, unread: messages.filter((m) => m.fromClient && !m.readAt).length,
  };
}
