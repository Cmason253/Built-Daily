/** The group chat ("BUILT DAILY Chat"): pure rules shared by the stores, server actions and UI. */

export const COMMUNITY_NAME = "BUILT DAILY Chat";
export const COMMUNITY_GUIDELINES_VERSION = "2026-12-v1";

export const COMMUNITY_GUIDELINES = [
  "Lift each other up. Celebrate wins, share ideas, encourage effort.",
  "What's shared here stays here. Don't screenshot or repost other members.",
  "Share your own story only. No medical, diet or mental-health advice to others.",
  "No selling, spam or politics. Keep it about building better days.",
  "Photos: only of yourself or things you own. No one else without their OK.",
  "Your mentor can remove messages and members that don't fit these rules.",
] as const;

export const REACTIONS = {
  heart: "❤️",
  thumbs_up: "👍",
  haha: "😂",
  emphasis: "‼️",
  fire: "🔥",
  muscle: "💪",
} as const;
export type ReactionKind = keyof typeof REACTIONS;
export const REACTION_KINDS = Object.keys(REACTIONS) as ReactionKind[];

export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_PHOTO_BYTES = 3 * 1024 * 1024;

/** "Marcus Reid" → "Marcus R." (members pick their own; this is just the suggestion). */
export function suggestedDisplayName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0].slice(0, 40);
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`.slice(0, 40);
}

export function initialsOf(name: string): string {
  const parts = name.replace(/[^\p{L}\p{N}\s]/gu, " ").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

export interface ChatMessageLike {
  id: string;
  authorId: string;
  createdAt: string; // ISO
}

/** Where the chat shows a centred timestamp ("Today 3:25 PM"): first message, and after 15+ quiet minutes. */
export function showTimestampBefore(prev: ChatMessageLike | undefined, cur: ChatMessageLike, gapMinutes = 15): boolean {
  if (!prev) return true;
  return new Date(cur.createdAt).getTime() - new Date(prev.createdAt).getTime() >= gapMinutes * 60_000;
}

/**
 * iMessage-style grouping: consecutive messages from the same person within 5 minutes form a run.
 * The first of a run shows the sender's name; the last gets the bubble tail and avatar.
 */
export function runPosition(list: ChatMessageLike[], i: number, gapMinutes = 5): { first: boolean; last: boolean } {
  const cur = list[i];
  const near = (a?: ChatMessageLike, b?: ChatMessageLike) =>
    !!a && !!b && a.authorId === b.authorId && Math.abs(new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) < gapMinutes * 60_000;
  const prev = list[i - 1];
  const next = list[i + 1];
  const first = !near(prev, cur) || showTimestampBefore(prev, cur);
  const last = !near(cur, next) || (!!next && showTimestampBefore(cur, next));
  return { first, last };
}

/** Reaction tallies for one message, in a stable order, flagging the viewer's own. */
export function tallyReactions(rows: { userId: string; kind: ReactionKind }[], viewerId: string) {
  return REACTION_KINDS.map((kind) => {
    const of = rows.filter((r) => r.kind === kind);
    return { kind, emoji: REACTIONS[kind], count: of.length, mine: of.some((r) => r.userId === viewerId) };
  }).filter((t) => t.count > 0);
}
