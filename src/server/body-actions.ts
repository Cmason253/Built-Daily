"use server";

import { z } from "zod";
import { requireClient } from "@/lib/auth/viewer";
import { BodyUserError, getBodyStore } from "@/lib/body/store";
import { InvalidImageError, sanitizeJpeg } from "@/lib/community/jpeg";
import { getNow } from "@/lib/config/env";
import { hasConsent } from "@/lib/domain/agreements";
import { parseBodyStats, PROGRESS_PHOTO_CONSENT_VERSION, type BodyStatsInput } from "@/lib/domain/body";
import { toDateKey } from "@/lib/domain/dates";
import { getRepository } from "@/lib/repo";
import { rateLimit } from "@/lib/security/rate-limit";
import { failure, refreshClient, UserFacingError, type ActionResult } from "./shared";

/**
 * Body stats, weigh-ins and progress photos. Only the client changes their own; mentors read
 * (src/lib/dal/body.ts). Values and photos are never logged; audits carry ids only.
 */

const MAX_BYTES = 4 * 1024 * 1024;

async function clientContext() {
  const viewer = await requireClient();
  const repo = await getRepository();
  const today = toDateKey(getNow(), viewer.profile.timezone);
  return { viewer, repo, today, store: await getBodyStore() };
}

const fail = (e: unknown, scope: string): ActionResult => failure(e instanceof BodyUserError ? new UserFacingError(e.message) : e, scope);

/** Age (from birth date), height, and optionally today's weight. Blank fields are left as they were. */
export async function saveBodyStats(input: BodyStatsInput): Promise<ActionResult> {
  try {
    const { viewer, repo, today, store } = await clientContext();
    const v = parseBodyStats(input, today);
    const prev = await store.getStats(viewer.id);
    await store.saveStats(viewer.id, { birthDate: v.birthDate ?? prev.birthDate, heightIn: v.heightIn ?? prev.heightIn });
    if (v.weightLb !== null) await store.logWeight(viewer.id, today, v.weightLb);
    await repo.writeAudit({ actorId: viewer.id, action: "body.stats_saved", entityType: "client_body_stats", entityId: viewer.id, clientId: viewer.id });
    refreshClient(viewer.id);
    return { ok: true, message: "Saved." };
  } catch (e) {
    return fail(e, "body stats");
  }
}

export async function deleteWeighIn(input: { id: string }): Promise<ActionResult> {
  try {
    const { id } = z.object({ id: z.uuid() }).parse(input);
    const { viewer, repo, store } = await clientContext();
    await store.deleteWeighIn(viewer.id, id);
    await repo.writeAudit({ actorId: viewer.id, action: "body.weigh_in_deleted", entityType: "progress_measurements", entityId: id, clientId: viewer.id });
    refreshClient(viewer.id);
    return { ok: true };
  } catch (e) {
    return fail(e, "body weigh-in");
  }
}

/** FormData: photo (JPEG), takenOn (YYYY-MM-DD, optional), isBefore, shared ("on"/"true"), consent. */
export async function uploadProgressPhoto(form: FormData): Promise<ActionResult> {
  try {
    const { viewer, repo, today, store } = await clientContext();
    if (!rateLimit(`progress-photo:${viewer.id}`, 20, 60 * 60_000).ok) throw new UserFacingError("That's a lot of photos for one hour. Try again later.");
    const flag = (k: string) => ["on", "true"].includes(String(form.get(k) ?? ""));
    const takenRaw = String(form.get("takenOn") ?? "") || today;
    const takenOn = z.iso.date().parse(takenRaw);
    if (takenOn > today) throw new UserFacingError("The photo date can't be in the future.");

    const consents = await repo.listConsents(viewer.id);
    if (!hasConsent(consents, "progress_photos")) {
      if (!flag("consent")) throw new UserFacingError("Please confirm how your photos are stored before uploading.");
      await repo.recordConsent({ userId: viewer.id, type: "progress_photos", version: PROGRESS_PHOTO_CONSENT_VERSION, granted: true, source: "app" });
    }

    const file = form.get("photo");
    if (!(file instanceof File) || file.size === 0) throw new UserFacingError("Choose a photo first.");
    if (file.size > MAX_BYTES) throw new UserFacingError("That photo is too large (4 MB max).");
    let clean;
    try {
      clean = sanitizeJpeg(new Uint8Array(await file.arrayBuffer())); // strips location and other metadata
    } catch (e) {
      if (e instanceof InvalidImageError) throw new UserFacingError("That photo couldn't be read. Try a different one.");
      throw e;
    }
    if (clean.width > 4096 || clean.height > 4096) throw new UserFacingError("That photo is too large.");

    const existing = await store.listPhotos(viewer.id);
    if (existing.length >= 40) throw new UserFacingError("You've reached 40 photos. Delete an older one to add more.");
    const isBefore = flag("isBefore") || existing.length === 0;
    const id = await store.addPhoto(viewer.id, { takenOn, isBefore, shared: flag("shared"), bytes: clean.bytes });
    await repo.writeAudit({ actorId: viewer.id, action: "body.photo_added", entityType: "progress_photos", entityId: id, clientId: viewer.id });
    refreshClient(viewer.id);
    return { ok: true, message: "Photo added." };
  } catch (e) {
    return fail(e, "progress photo");
  }
}

export async function updateProgressPhoto(input: { id: string; isBefore?: boolean; shared?: boolean }): Promise<ActionResult> {
  try {
    const v = z.object({ id: z.uuid(), isBefore: z.literal(true).optional(), shared: z.boolean().optional() }).parse(input);
    const { viewer, repo, store } = await clientContext();
    await store.updatePhoto(viewer.id, v.id, { isBefore: v.isBefore, shared: v.shared });
    await repo.writeAudit({ actorId: viewer.id, action: "body.photo_updated", entityType: "progress_photos", entityId: v.id, clientId: viewer.id });
    refreshClient(viewer.id);
    return { ok: true };
  } catch (e) {
    return fail(e, "progress photo");
  }
}

export async function deleteProgressPhoto(input: { id: string }): Promise<ActionResult> {
  try {
    const { id } = z.object({ id: z.uuid() }).parse(input);
    const { viewer, repo, store } = await clientContext();
    await store.deletePhoto(viewer.id, id);
    await repo.writeAudit({ actorId: viewer.id, action: "body.photo_deleted", entityType: "progress_photos", entityId: id, clientId: viewer.id });
    refreshClient(viewer.id);
    return { ok: true, message: "Photo deleted." };
  } catch (e) {
    return fail(e, "progress photo");
  }
}
