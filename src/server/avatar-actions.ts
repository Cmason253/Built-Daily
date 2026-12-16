"use server";

import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/auth/viewer";
import { getAvatarStore } from "@/lib/avatar/store";
import { InvalidImageError, sanitizeJpeg } from "@/lib/community/jpeg";
import { rateLimit } from "@/lib/security/rate-limit";
import { failure, UserFacingError, type ActionResult } from "./shared";

const MAX_BYTES = 2 * 1024 * 1024;

/** Profile photo. The image is never logged. */
export async function uploadAvatar(form: FormData): Promise<ActionResult> {
  try {
    const viewer = await requireViewer();
    if (!rateLimit(`avatar:${viewer.id}`, 10, 60 * 60_000).ok) throw new UserFacingError("Too many changes. Try again later.");
    const file = form.get("photo");
    if (!(file instanceof File) || file.size === 0) throw new UserFacingError("Choose a photo.");
    if (file.size > MAX_BYTES) throw new UserFacingError("That photo is too large (2 MB max).");
    let clean: ReturnType<typeof sanitizeJpeg>;
    try {
      clean = sanitizeJpeg(new Uint8Array(await file.arrayBuffer())); // strips location and other metadata
    } catch (e) {
      if (e instanceof InvalidImageError) throw new UserFacingError("That photo couldn't be read. Try a different one.");
      throw e;
    }
    if (clean.width > 1024 || clean.height > 1024) throw new UserFacingError("That photo is too large.");
    await (await getAvatarStore()).save(viewer.id, clean.bytes);
    revalidatePath("/", "layout");
    return { ok: true, message: "Profile photo updated" };
  } catch (e) {
    return failure(e, "avatar.upload");
  }
}

export async function removeAvatar(): Promise<ActionResult> {
  try {
    const viewer = await requireViewer();
    await (await getAvatarStore()).remove(viewer.id);
    revalidatePath("/", "layout");
    return { ok: true, message: "Profile photo removed" };
  } catch (e) {
    return failure(e, "avatar.remove");
  }
}
