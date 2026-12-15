import "server-only";
import type { ReactionKind } from "../domain/community";

/**
 * Group chat data access. The Supabase implementation runs as the signed-in user, so Row Level
 * Security (migration 17) enforces membership, authorship and moderation. The demo implementation
 * mirrors those rules in code. The DAL (src/lib/dal/community.ts) checks access before calling either.
 */

export interface CommunityMember {
  userId: string;
  displayName: string;
  isStaff: boolean;
  joinedAt: string;
  lastReadAt: string;
  mutedUntil: string | null;
  removedAt: string | null;
}

export interface CommunityMessage {
  id: string;
  authorId: string;
  body: string | null;
  photoPath: string | null;
  photoWidth: number | null;
  photoHeight: number | null;
  createdAt: string;
}

export interface CommunityReaction { messageId: string; userId: string; kind: ReactionKind }

export interface CommunityReport {
  id: string;
  messageId: string;
  reporterId: string;
  reason: string | null;
  createdAt: string;
}

export type ModerationAction = "mute" | "unmute" | "remove" | "restore";

export interface CommunityStore {
  isOpen(): Promise<boolean>;
  setOpen(open: boolean, actorId: string): Promise<void>;
  getMember(userId: string): Promise<CommunityMember | null>;
  listMembers(): Promise<CommunityMember[]>;
  join(userId: string, displayName: string, guidelinesVersion: string): Promise<void>;
  markRead(userId: string): Promise<void>;
  unreadCount(userId: string): Promise<number>;
  /** Newest `limit` messages (optionally older than `before`), returned oldest first. */
  listMessages(opts: { before?: string; limit: number }): Promise<CommunityMessage[]>;
  getMessage(id: string): Promise<CommunityMessage | null>;
  listReactions(messageIds: string[]): Promise<CommunityReaction[]>;
  postMessage(input: { authorId: string; body: string | null; photo: { path: string; width: number; height: number } | null }): Promise<CommunityMessage>;
  /** Returns the removed message's photo path (if any) so the caller deletes the file. */
  deleteMessage(id: string, actorId: string): Promise<string | null>;
  setReaction(messageId: string, userId: string, kind: ReactionKind | null): Promise<void>;
  report(messageId: string, reporterId: string, reason: string | null): Promise<void>;
  listOpenReports(): Promise<CommunityReport[]>;
  resolveReport(id: string, actorId: string): Promise<void>;
  moderate(userId: string, action: ModerationAction, actorId: string, hours?: number): Promise<void>;
  uploadPhoto(path: string, bytes: Uint8Array): Promise<void>;
  readPhoto(path: string): Promise<Uint8Array | null>;
  removePhoto(path: string): Promise<void>;
}

/** A refusal whose message is safe to show (e.g. "You're muted"). */
export class CommunityUserError extends Error {}

export async function getCommunityStore(): Promise<CommunityStore> {
  const { dataMode } = await import("../config/env");
  if (dataMode() === "supabase") return (await import("./supabase-store")).supabaseCommunityStore();
  return (await import("./demo-store")).demoCommunityStore;
}
