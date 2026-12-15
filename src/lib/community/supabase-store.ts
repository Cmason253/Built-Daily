import "server-only";
import { createSupabaseServerClient } from "../supabase/server";
import type { ReactionKind } from "../domain/community";
import { CommunityUserError, type CommunityMember, type CommunityMessage, type CommunityStore } from "./store";

/** Supabase implementation, running as the signed-in user: RLS from migration 17 enforces every rule. */

type Err = { message: string; code?: string } | null;
const BUCKET = "community-photos";

function fail(error: NonNullable<Err>, what: string): never {
  // P0001 = a message written for people (e.g. "Your access to the group chat has been removed.").
  if (error.code === "P0001") throw new CommunityUserError(error.message);
  if (error.code === "42501" || error.message.includes("row-level security")) throw new CommunityUserError("You can't do that in the group chat right now.");
  throw new Error(`${what} failed (${error.code ?? "db"})`); // never include row data
}
function ok<T>(r: { data: T; error: Err }, what: string): T {
  if (r.error) fail(r.error, what);
  return r.data;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const toMessage = (r: any): CommunityMessage => ({
  id: r.id, authorId: r.author_id, body: r.body, photoPath: r.photo_path, photoWidth: r.photo_width, photoHeight: r.photo_height, createdAt: r.created_at,
});
const toMember = (r: any): CommunityMember => ({
  userId: r.user_id, displayName: r.display_name, isStaff: !!r.is_staff, joinedAt: r.joined_at,
  lastReadAt: r.last_read_at ?? r.joined_at, mutedUntil: r.muted_until ?? null, removedAt: r.removed_at ?? null,
});
const MSG_COLS = "id, author_id, body, photo_path, photo_width, photo_height, created_at";

export async function supabaseCommunityStore(): Promise<CommunityStore> {
  const sb = await createSupabaseServerClient();
  return {
    async isOpen() {
      const r = ok(await sb.from("feature_flags").select("enabled").eq("key", "community").maybeSingle(), "community flag");
      return !!(r as any)?.enabled;
    },
    async setOpen(open) { ok(await sb.rpc("set_community_open", { p_open: open }), "community open"); },
    async getMember(userId) {
      const own = ok(await sb.from("community_members").select("user_id, display_name, joined_at, last_read_at, muted_until, removed_at").eq("user_id", userId).maybeSingle(), "community member");
      return own ? toMember(own) : null;
    },
    async listMembers() {
      return (ok(await sb.rpc("community_member_list"), "community members") as any[] ?? []).map(toMember);
    },
    async join(_userId, displayName, version) {
      ok(await sb.rpc("join_community", { p_display_name: displayName, p_guidelines_version: version }), "community join");
    },
    async markRead() { ok(await sb.rpc("mark_community_read"), "community read"); },
    async unreadCount() { return Number(ok(await sb.rpc("community_unread_count"), "community unread") ?? 0); },
    async listMessages({ before, limit }) {
      let q = sb.from("community_messages").select(MSG_COLS).order("created_at", { ascending: false }).limit(limit);
      if (before) q = q.lt("created_at", before);
      return (ok(await q, "community messages") as any[]).map(toMessage).reverse();
    },
    async getMessage(id) {
      const r = ok(await sb.from("community_messages").select(MSG_COLS).eq("id", id).maybeSingle(), "community message");
      return r ? toMessage(r) : null;
    },
    async listReactions(ids) {
      if (!ids.length) return [];
      const rows = ok(await sb.from("community_reactions").select("message_id, user_id, kind").in("message_id", ids), "community reactions") as any[];
      return rows.map((r) => ({ messageId: r.message_id, userId: r.user_id, kind: r.kind as ReactionKind }));
    },
    async postMessage({ authorId, body, photo }) {
      const r = ok(await sb.from("community_messages").insert({
        author_id: authorId, body, photo_path: photo?.path ?? null, photo_width: photo?.width ?? null, photo_height: photo?.height ?? null,
      }).select(MSG_COLS).single(), "community post");
      return toMessage(r);
    },
    async deleteMessage(id) {
      return (ok(await sb.rpc("delete_community_message", { p_id: id }), "community delete") as string | null) ?? null;
    },
    async setReaction(messageId, userId, kind) {
      if (!kind) {
        ok(await sb.from("community_reactions").delete().eq("message_id", messageId).eq("user_id", userId), "community unreact");
        return;
      }
      ok(await sb.from("community_reactions").upsert({ message_id: messageId, user_id: userId, kind }, { onConflict: "message_id,user_id" }), "community react");
    },
    async report(messageId, _reporterId, reason) {
      ok(await sb.rpc("report_community_message", { p_id: messageId, p_reason: reason ?? "" }), "community report");
    },
    async listOpenReports() {
      const rows = ok(await sb.from("community_reports").select("id, message_id, reporter_id, reason, created_at").is("resolved_at", null).order("created_at"), "community reports") as any[];
      return rows.map((r) => ({ id: r.id, messageId: r.message_id, reporterId: r.reporter_id, reason: r.reason, createdAt: r.created_at }));
    },
    async resolveReport(id, actorId) {
      ok(await sb.from("community_reports").update({ resolved_at: new Date().toISOString(), resolved_by: actorId }).eq("id", id), "community resolve");
    },
    async moderate(userId, action, _actorId, hours = 24) {
      ok(await sb.rpc("moderate_community_member", { p_user: userId, p_action: action, p_hours: hours }), "community moderate");
    },
    async uploadPhoto(path, bytes) {
      const r = await sb.storage.from(BUCKET).upload(path, bytes, { contentType: "image/jpeg", upsert: false });
      if (r.error) throw new CommunityUserError("The photo couldn't be uploaded. Please try again.");
    },
    async readPhoto(path) {
      const r = await sb.storage.from(BUCKET).download(path);
      if (r.error || !r.data) return null;
      return new Uint8Array(await r.data.arrayBuffer());
    },
    async removePhoto(path) { await sb.storage.from(BUCKET).remove([path]); },
  };
}
