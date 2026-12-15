import "server-only";
import { randomUUID } from "node:crypto";
import { getNow } from "../config/env";
import { toDateKey } from "../domain/dates";
import { DEFAULT_MENTOR_SETTINGS } from "../domain/types";
import { demoDb } from "../repo/demo";
import { CommunityUserError, type CommunityMember, type CommunityStore } from "./store";

/** In-memory group chat for demo mode. Mirrors migration 17's rules. Photos live in process memory. */

const g = globalThis as unknown as { __builtDailyCommunityPhotos?: Map<string, Uint8Array> };
const photos = () => (g.__builtDailyCommunityPhotos ??= new Map());

const nowIso = () => getNow().toISOString();
const db = () => demoDb().community;
const roles = (userId: string) => demoDb().profiles.find((p) => p.id === userId)?.roles ?? [];
const isStaff = (userId: string) => roles(userId).some((r) => r === "mentor" || r === "super_admin");
const activeMember = (userId: string) => db().members.find((m) => m.userId === userId && !m.removedAt);
const canPost = (userId: string) => {
  const m = activeMember(userId);
  return !!m && (!m.mutedUntil || new Date(m.mutedUntil) <= getNow());
};
const audit = (actorId: string, action: string, entityType: string, entityId: string | null, clientId: string | null) =>
  demoDb().auditLogs.push({ actorId, action, entityType, entityId, clientId, createdAt: nowIso() });

function toMember(m: ReturnType<typeof db>["members"][number]): CommunityMember {
  return { userId: m.userId, displayName: m.displayName, isStaff: isStaff(m.userId), joinedAt: m.joinedAt, lastReadAt: m.lastReadAt, mutedUntil: m.mutedUntil, removedAt: m.removedAt };
}

export const demoCommunityStore: CommunityStore = {
  async isOpen() { return db().open; },
  async setOpen(open, actorId) {
    if (!roles(actorId).includes("super_admin")) throw new CommunityUserError("Only the administrator can do that.");
    db().open = open;
    audit(actorId, open ? "community.opened" : "community.closed", "feature_flag", "community", null);
  },
  async getMember(userId) {
    const m = db().members.find((x) => x.userId === userId);
    return m ? toMember(m) : null;
  },
  async listMembers() { return db().members.map(toMember); },
  async join(userId, displayName, guidelinesVersion) {
    if (!db().open) throw new CommunityUserError("The group chat is closed right now.");
    const existing = db().members.find((m) => m.userId === userId);
    if (existing?.removedAt) throw new CommunityUserError("Your access to the group chat has been removed.");
    if (existing) Object.assign(existing, { displayName, guidelinesVersion });
    else db().members.push({ userId, displayName, guidelinesVersion, joinedAt: nowIso(), lastReadAt: nowIso(), mutedUntil: null, removedAt: null });
  },
  async markRead(userId) {
    const m = activeMember(userId);
    if (m) m.lastReadAt = nowIso();
  },
  async unreadCount(userId) {
    const m = activeMember(userId);
    if (!m || !db().open) return 0;
    return db().messages.filter((x) => x.authorId !== userId && x.createdAt > m.lastReadAt).length;
  },
  async listMessages({ before, limit }) {
    const all = [...db().messages].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const older = before ? all.filter((m) => m.createdAt < before) : all;
    return older.slice(-limit).map((m) => ({ ...m }));
  },
  async getMessage(id) {
    const m = db().messages.find((x) => x.id === id);
    return m ? { ...m } : null;
  },
  async listReactions(ids) {
    const set = new Set(ids);
    return db().reactions.filter((r) => set.has(r.messageId)).map((r) => ({ ...r }));
  },
  async postMessage({ authorId, body, photo }) {
    if (!canPost(authorId)) throw new CommunityUserError("You can't post in the group chat right now.");
    const m = { id: randomUUID(), authorId, body, photoPath: photo?.path ?? null, photoWidth: photo?.width ?? null, photoHeight: photo?.height ?? null, createdAt: nowIso() };
    db().messages.push(m);
    return { ...m };
  },
  async deleteMessage(id, actorId) {
    const c = db();
    const m = c.messages.find((x) => x.id === id);
    if (!m) throw new CommunityUserError("That message is already gone.");
    const own = m.authorId === actorId && !!activeMember(actorId);
    if (!own && !isStaff(actorId)) throw new CommunityUserError("You can only delete your own messages.");
    c.messages = c.messages.filter((x) => x.id !== id);
    c.reactions = c.reactions.filter((r) => r.messageId !== id);
    c.reports = c.reports.filter((r) => r.messageId !== id);
    if (m.authorId !== actorId) audit(actorId, "community.message_removed", "community_message", id, m.authorId);
    return m.photoPath;
  },
  async setReaction(messageId, userId, kind) {
    const c = db();
    if (!canPost(userId) || !c.messages.some((m) => m.id === messageId)) throw new CommunityUserError("You can't react right now.");
    c.reactions = c.reactions.filter((r) => !(r.messageId === messageId && r.userId === userId));
    if (kind) c.reactions.push({ messageId, userId, kind });
  },
  async report(messageId, reporterId, reason) {
    const c = db();
    if (!activeMember(reporterId) || !c.messages.some((m) => m.id === messageId)) throw new CommunityUserError("That message is no longer available.");
    if (c.reports.some((r) => r.messageId === messageId && r.reporterId === reporterId)) return;
    c.reports.push({ id: randomUUID(), messageId, reporterId, reason, createdAt: nowIso(), resolvedAt: null });
    for (const admin of demoDb().profiles.filter((p) => p.roles.includes("super_admin"))) {
      demoDb().mentorTasks.push({
        id: randomUUID(), mentorId: admin.id, clientId: null, title: "Review a reported group chat message", notes: "Open Community to review it.",
        priority: "high", showInPriorities: true, dueDate: toDateKey(getNow(), DEFAULT_MENTOR_SETTINGS.timezone), completedAt: null, createdAt: nowIso(),
      });
    }
  },
  async listOpenReports() {
    return db().reports.filter((r) => !r.resolvedAt).map(({ resolvedAt: _r, ...r }) => r); // eslint-disable-line @typescript-eslint/no-unused-vars
  },
  async resolveReport(id, actorId) {
    if (!isStaff(actorId)) throw new CommunityUserError("Not permitted.");
    const r = db().reports.find((x) => x.id === id);
    if (r) r.resolvedAt = nowIso();
  },
  async moderate(userId, action, actorId, hours = 24) {
    if (!isStaff(actorId)) throw new CommunityUserError("Not permitted.");
    if (userId === actorId) throw new CommunityUserError("You can't moderate yourself.");
    const m = db().members.find((x) => x.userId === userId);
    if (!m) throw new CommunityUserError("That member isn't in the chat.");
    if (action === "mute") m.mutedUntil = new Date(getNow().getTime() + Math.min(Math.max(hours, 1), 720) * 3_600_000).toISOString();
    if (action === "unmute") m.mutedUntil = null;
    if (action === "remove") m.removedAt = nowIso();
    if (action === "restore") Object.assign(m, { removedAt: null, mutedUntil: null });
    audit(actorId, `community.member_${action}`, "community_member", userId, userId);
  },
  async uploadPhoto(path, bytes) { photos().set(path, bytes); },
  async readPhoto(path) { return photos().get(path) ?? null; },
  async removePhoto(path) { photos().delete(path); },
};
