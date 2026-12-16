import "server-only";
import type { Viewer } from "../auth/viewer";
import { getAvatarStore } from "../avatar/store";
import { communityAccess } from "./community";

/**
 * Who may see someone's profile photo. Mirrors app_private.can_view_avatar (migration 27):
 * yourself, staff see everyone, everyone sees mentors/admin, and community chat members see each other.
 */
export async function canViewAvatar(viewer: Viewer, targetId: string): Promise<boolean> {
  if (viewer.id === targetId || viewer.isStaff) return true;
  const store = await getAvatarStore();
  if (await store.isStaff(targetId)) return true;
  const access = await communityAccess(viewer);
  if (!access.open || !access.member || access.member.removedAt) return false;
  const other = await access.store.getMember(targetId);
  return !!other && !other.removedAt;
}

/** Photo URLs for people the caller is already allowed to show. Missing = no photo (show initials). */
export async function avatarUrls(ids: string[]): Promise<Map<string, string>> {
  return (await getAvatarStore()).urls(ids);
}
