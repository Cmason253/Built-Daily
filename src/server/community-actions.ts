"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff, requireViewer } from "@/lib/auth/viewer";
import { InvalidImageError, sanitizeJpeg } from "@/lib/community/jpeg";
import { CommunityUserError } from "@/lib/community/store";
import { communityAccess, loadCommunityFeed, type ChatFeed } from "@/lib/dal/community";
import { AccessDeniedError } from "@/lib/dal/access";
import { COMMUNITY_GUIDELINES_VERSION, MAX_MESSAGE_LENGTH, MAX_PHOTO_BYTES, REACTION_KINDS } from "@/lib/domain/community";
import { rateLimit } from "@/lib/security/rate-limit";
import { failure, UserFacingError, type ActionResult } from "./shared";

/** Group chat actions. Message text and photos are never logged; failures log the operation only. */

const fail = (e: unknown, scope: string): { ok: false; error: string } => {
  if (e instanceof CommunityUserError) return { ok: false, error: e.message };
  return failure(e, scope) as { ok: false; error: string };
};
const refresh = () => {
  revalidatePath("/client", "layout");
  revalidatePath("/mentor/community");
};

export async function getCommunityFeed(before?: string): Promise<{ ok: true; feed: ChatFeed } | { ok: false; error: string }> {
  try {
    const viewer = await requireViewer();
    const cursor = before === undefined ? undefined : z.iso.datetime({ offset: true }).parse(before);
    return { ok: true, feed: await loadCommunityFeed(viewer, cursor) };
  } catch (e) {
    return fail(e, "community feed");
  }
}

const displayName = z.string().trim().min(2, "Use at least 2 characters.").max(40, "Keep it under 40 characters.")
  .regex(/^[\p{L}\p{N} .,'·&()-]+$/u, "Use letters, numbers and simple punctuation only.");

export async function joinCommunity(input: { displayName: string; acceptGuidelines: boolean }): Promise<ActionResult> {
  try {
    const viewer = await requireViewer();
    const name = displayName.parse(input.displayName);
    if (input.acceptGuidelines !== true) throw new UserFacingError("Please agree to the community guidelines.");
    const access = await communityAccess(viewer);
    if (!access.canJoin) throw new CommunityUserError(access.removed ? "Your access to the group chat has been removed." : "The group chat isn't available right now.");
    await access.store.join(viewer.id, name, COMMUNITY_GUIDELINES_VERSION);
    refresh();
    return { ok: true, message: "Welcome to Built Daily Chat." };
  } catch (e) {
    return fail(e, "community join");
  }
}

export async function markCommunityRead(): Promise<ActionResult> {
  try {
    const viewer = await requireViewer();
    const access = await communityAccess(viewer);
    if (access.member && !access.removed) {
      const had = await access.store.unreadCount(viewer.id);
      await access.store.markRead(viewer.id);
      // Clear the unread badge in the menu / tab bar.
      if (had > 0) revalidatePath(viewer.isClient ? "/client" : "/mentor", "layout");
    }
    return { ok: true };
  } catch (e) {
    return fail(e, "community read");
  }
}

/** FormData: body (text, optional), photo (JPEG file, optional). At least one is required. */
export async function postCommunityMessage(form: FormData): Promise<ActionResult> {
  let uploaded: string | null = null;
  try {
    const viewer = await requireViewer();
    if (!rateLimit(`community-post:${viewer.id}`, 20, 60_000).ok) throw new UserFacingError("Slow down a little. Try again in a minute.");
    const access = await communityAccess(viewer);
    if (!access.canPost) {
      throw new CommunityUserError(access.mutedUntil ? "You're muted in the group chat for now." : "You can't post in the group chat right now.");
    }
    const rawBody = form.get("body");
    const body = typeof rawBody === "string" ? rawBody.trim() : "";
    if (body.length > MAX_MESSAGE_LENGTH) throw new UserFacingError(`Keep messages under ${MAX_MESSAGE_LENGTH} characters.`);
    const file = form.get("photo");
    let photo: { path: string; width: number; height: number } | null = null;
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_PHOTO_BYTES) throw new UserFacingError("That photo is too large (3 MB max).");
      let clean;
      try {
        clean = sanitizeJpeg(new Uint8Array(await file.arrayBuffer())); // strips location and other metadata
      } catch (e) {
        if (e instanceof InvalidImageError) throw new UserFacingError("That photo couldn't be read. Try a different one.");
        throw e;
      }
      if (clean.width > 4096 || clean.height > 4096) throw new UserFacingError("That photo is too large.");
      const path = `${viewer.id}/${randomUUID()}.jpg`;
      await access.store.uploadPhoto(path, clean.bytes);
      uploaded = path;
      photo = { path, width: clean.width, height: clean.height };
    }
    if (!body && !photo) throw new UserFacingError("Write a message or add a photo.");
    await access.store.postMessage({ authorId: viewer.id, body: body || null, photo });
    uploaded = null;
    await access.store.markRead(viewer.id);
    refresh();
    return { ok: true };
  } catch (e) {
    if (uploaded) {
      const store = await (await import("@/lib/community/store")).getCommunityStore();
      await store.removePhoto(uploaded).catch(() => {});
    }
    return fail(e, "community post");
  }
}

export async function deleteCommunityMessage(messageId: string): Promise<ActionResult> {
  try {
    const viewer = await requireViewer();
    const id = z.uuid().parse(messageId);
    const access = await communityAccess(viewer);
    if (!access.canRead) throw new AccessDeniedError();
    const photoPath = await access.store.deleteMessage(id, viewer.id);
    if (photoPath) await access.store.removePhoto(photoPath).catch(() => {});
    refresh();
    return { ok: true, message: "Message deleted." };
  } catch (e) {
    return fail(e, "community delete");
  }
}

export async function reactToMessage(messageId: string, kind: string | null): Promise<ActionResult> {
  try {
    const viewer = await requireViewer();
    const id = z.uuid().parse(messageId);
    const k = kind === null ? null : z.enum(REACTION_KINDS as [string, ...string[]]).parse(kind);
    if (!rateLimit(`community-react:${viewer.id}`, 60, 60_000).ok) throw new UserFacingError("Slow down a little.");
    const access = await communityAccess(viewer);
    if (!access.canPost) throw new CommunityUserError("You can't react right now.");
    await access.store.setReaction(id, viewer.id, k as Parameters<typeof access.store.setReaction>[2]);
    return { ok: true };
  } catch (e) {
    return fail(e, "community react");
  }
}

export async function reportCommunityMessage(messageId: string, reason: string): Promise<ActionResult> {
  try {
    const viewer = await requireViewer();
    const id = z.uuid().parse(messageId);
    const why = z.string().trim().max(500).parse(reason ?? "");
    if (!rateLimit(`community-report:${viewer.id}`, 10, 60 * 60_000).ok) throw new UserFacingError("Too many reports. Try again later.");
    const access = await communityAccess(viewer);
    if (!access.member || access.removed) throw new AccessDeniedError();
    await access.store.report(id, viewer.id, why || null);
    revalidatePath("/mentor", "layout");
    return { ok: true, message: "Thanks. Your mentor will take a look." };
  } catch (e) {
    return fail(e, "community report");
  }
}

// ---- Staff moderation -------------------------------------------------------------------

export async function moderateCommunityMember(userId: string, action: "mute" | "unmute" | "remove" | "restore"): Promise<ActionResult> {
  try {
    const viewer = await requireStaff();
    const id = z.uuid().parse(userId);
    const a = z.enum(["mute", "unmute", "remove", "restore"]).parse(action);
    const access = await communityAccess(viewer);
    await access.store.moderate(id, a, viewer.id, 24);
    refresh();
    const label = { mute: "Muted for 24 hours.", unmute: "Unmuted.", remove: "Removed from the chat.", restore: "Restored." }[a];
    return { ok: true, message: label };
  } catch (e) {
    return fail(e, "community moderate");
  }
}

export async function resolveCommunityReport(reportId: string): Promise<ActionResult> {
  try {
    const viewer = await requireStaff();
    const id = z.uuid().parse(reportId);
    const access = await communityAccess(viewer);
    await access.store.resolveReport(id, viewer.id);
    refresh();
    return { ok: true, message: "Report dismissed." };
  } catch (e) {
    return fail(e, "community resolve");
  }
}

export async function setCommunityOpen(open: boolean): Promise<ActionResult> {
  try {
    const viewer = await requireStaff();
    if (!viewer.isAdmin) throw new UserFacingError("Only the administrator can do that.");
    const access = await communityAccess(viewer);
    await access.store.setOpen(z.boolean().parse(open), viewer.id);
    refresh();
    return { ok: true, message: open ? "Group chat is open." : "Group chat is closed." };
  } catch (e) {
    return fail(e, "community open");
  }
}
