import "server-only";
import type { Viewer } from "../auth/viewer";
import { getNow } from "../config/env";
import { initialsOf, tallyReactions, type ReactionKind } from "../domain/community";
import { getCommunityStore, type CommunityMember, type CommunityStore } from "../community/store";
import { AccessDeniedError } from "./access";
import { avatarUrls } from "./avatar";

/**
 * Group chat access, resolved for one viewer. Clients and staff may join; reading needs an active
 * membership (staff may read to moderate); posting needs an active, un-muted membership.
 * Other members are only ever shown by the display name they chose.
 */

export interface CommunityAccess {
  store: CommunityStore;
  open: boolean;
  member: CommunityMember | null;
  canJoin: boolean;
  canRead: boolean;
  canPost: boolean;
  removed: boolean;
  mutedUntil: string | null;
}

export async function communityAccess(viewer: Viewer): Promise<CommunityAccess> {
  const store = await getCommunityStore();
  const open = await store.isOpen();
  const member = await store.getMember(viewer.id);
  const active = !!member && !member.removedAt;
  const muted = active && !!member!.mutedUntil && new Date(member!.mutedUntil) > getNow();
  return {
    store,
    open,
    member,
    canJoin: open && (viewer.isClient || viewer.isStaff) && !member?.removedAt,
    canRead: open && (active || viewer.isStaff),
    canPost: open && active && !muted,
    removed: !!member?.removedAt,
    mutedUntil: muted ? member!.mutedUntil : null,
  };
}

export interface ChatMessageView {
  id: string;
  authorId: string;
  authorName: string;
  initials: string;
  authorIsStaff: boolean;
  authorAvatarUrl: string | null;
  isMine: boolean;
  body: string | null;
  photo: { src: string; width: number; height: number } | null;
  createdAt: string;
  reactions: ReturnType<typeof tallyReactions>;
  myReaction: ReactionKind | null;
  canDelete: boolean;
}

export interface ChatFeed {
  messages: ChatMessageView[];
  hasMore: boolean;
  memberCount: number;
  members: { userId: string; displayName: string; initials: string; isStaff: boolean; avatarUrl: string | null }[];
}

export const FEED_PAGE = 60;

export async function loadCommunityFeed(viewer: Viewer, before?: string): Promise<ChatFeed> {
  const access = await communityAccess(viewer);
  if (!access.canRead) throw new AccessDeniedError();
  const { store } = access;
  const [rows, members] = await Promise.all([store.listMessages({ before, limit: FEED_PAGE + 1 }), store.listMembers()]);
  const hasMore = rows.length > FEED_PAGE;
  const page = hasMore ? rows.slice(1) : rows;
  const reactions = await store.listReactions(page.map((m) => m.id));
  const byId = new Map(members.map((m) => [m.userId, m]));
  const active = members.filter((m) => !m.removedAt);
  const photos = await avatarUrls(active.map((m) => m.userId));
  return {
    hasMore,
    memberCount: active.length,
    members: active.map((m) => ({ userId: m.userId, displayName: m.displayName, initials: initialsOf(m.displayName), isStaff: m.isStaff, avatarUrl: photos.get(m.userId) ?? null })),
    messages: page.map((m) => {
      const author = byId.get(m.authorId);
      // Removed members' past messages stay (until deleted) but show a neutral name.
      const authorName = author && !author.removedAt ? author.displayName : "Former member";
      const mine = reactions.filter((r) => r.messageId === m.id);
      return {
        id: m.id,
        authorId: m.authorId,
        authorName,
        initials: initialsOf(authorName),
        authorIsStaff: !!author?.isStaff,
        authorAvatarUrl: author && !author.removedAt ? photos.get(m.authorId) ?? null : null,
        isMine: m.authorId === viewer.id,
        body: m.body,
        photo: m.photoPath ? { src: `/api/community/photos/${m.id}`, width: m.photoWidth ?? 1, height: m.photoHeight ?? 1 } : null,
        createdAt: m.createdAt,
        reactions: tallyReactions(mine, viewer.id),
        myReaction: mine.find((r) => r.userId === viewer.id)?.kind ?? null,
        canDelete: m.authorId === viewer.id || viewer.isStaff,
      };
    }),
  };
}

export interface ModerationView {
  open: boolean;
  reports: { id: string; messageId: string; preview: string; hasPhoto: boolean; authorName: string; reporterName: string; reason: string | null; createdAt: string }[];
  members: { userId: string; displayName: string; isStaff: boolean; joinedAt: string; mutedUntil: string | null; removedAt: string | null }[];
}

/** Staff only: open reports with a short preview, and every member with their status. */
export async function loadModeration(viewer: Viewer): Promise<ModerationView> {
  if (!viewer.isStaff) throw new AccessDeniedError();
  const access = await communityAccess(viewer);
  const { store } = access;
  const [reports, members] = await Promise.all([store.listOpenReports(), store.listMembers()]);
  const name = (id: string) => members.find((m) => m.userId === id)?.displayName ?? "Former member";
  const rows = await Promise.all(reports.map(async (r) => {
    const msg = await store.getMessage(r.messageId);
    if (!msg) return null;
    const text = msg.body ?? "";
    return {
      id: r.id, messageId: r.messageId, preview: text.length > 160 ? `${text.slice(0, 157)}…` : text, hasPhoto: !!msg.photoPath,
      authorName: name(msg.authorId), reporterName: name(r.reporterId), reason: r.reason, createdAt: r.createdAt,
    };
  }));
  const now = getNow();
  return {
    open: access.open,
    reports: rows.filter((r): r is NonNullable<typeof r> => !!r),
    members: members
      .map((m) => ({ userId: m.userId, displayName: m.displayName, isStaff: m.isStaff, joinedAt: m.joinedAt,
        mutedUntil: m.mutedUntil && new Date(m.mutedUntil) > now ? m.mutedUntil : null, removedAt: m.removedAt }))
      .sort((a, b) => Number(!!a.removedAt) - Number(!!b.removedAt) || a.displayName.localeCompare(b.displayName)),
  };
}
