import "server-only";
import { randomUUID } from "node:crypto";
import { dataMode } from "../config/env";
import { avatarUrlFor } from "../domain/avatar";
import { demoDb } from "../repo/demo";
import { createSupabaseAdminClient } from "../supabase/admin";
import { createSupabaseServerClient } from "../supabase/server";

const BUCKET = "avatars";
const STAFF_ROLES = ["mentor", "super_admin"];

/**
 * Profile photos. Writes run as the signed-in user (storage + profile RLS: own folder, own row only).
 * Reads of the image bytes also run as the user, so the `avatars_read` storage policy (migration 27)
 * decides. The service role is used only to look up which people have a photo (paths, never images),
 * because clients can't read other clients' profile rows. Callers check access first (src/lib/dal/avatar.ts).
 */
export interface AvatarStore {
  /** Saves a sanitized JPEG as the user's photo and returns its new URL. Replaces any previous photo. */
  save(userId: string, bytes: Uint8Array): Promise<string>;
  remove(userId: string): Promise<void>;
  read(userId: string): Promise<Uint8Array | null>;
  /** Photo URLs for the given people (only those who have one). */
  urls(userIds: string[]): Promise<Map<string, string>>;
  isStaff(userId: string): Promise<boolean>;
}

export async function getAvatarStore(): Promise<AvatarStore> {
  return dataMode() === "supabase" ? supabaseAvatarStore() : demoAvatarStore();
}

// ---------------------------------------------------------------- demo

const g = globalThis as unknown as { __builtDailyAvatars?: Map<string, { path: string; bytes: Uint8Array }> };
const demoFiles = () => (g.__builtDailyAvatars ??= new Map());

function demoAvatarStore(): AvatarStore {
  const profile = (id: string) => demoDb().profiles.find((p) => p.id === id);
  return {
    async save(userId, bytes) {
      const path = `${userId}/${randomUUID()}.jpg`;
      demoFiles().set(userId, { path, bytes });
      const url = avatarUrlFor(userId, path)!;
      const p = profile(userId);
      if (p) p.avatarUrl = url;
      return url;
    },
    async remove(userId) {
      demoFiles().delete(userId);
      const p = profile(userId);
      if (p) p.avatarUrl = null;
    },
    async read(userId) { return demoFiles().get(userId)?.bytes ?? null; },
    async urls(ids) {
      const out = new Map<string, string>();
      for (const id of ids) { const f = demoFiles().get(id); if (f) out.set(id, avatarUrlFor(id, f.path)!); }
      return out;
    },
    async isStaff(userId) { return !!profile(userId)?.roles.some((r) => STAFF_ROLES.includes(r)); },
  };
}

// ---------------------------------------------------------------- supabase

async function supabaseAvatarStore(): Promise<AvatarStore> {
  const sb = await createSupabaseServerClient();
  const admin = () => createSupabaseAdminClient();
  const currentPath = async (userId: string): Promise<string | null> => {
    const r = await admin().from("profiles").select("avatar_path").eq("id", userId).maybeSingle();
    if (r.error) throw new Error("avatar store: lookup failed");
    return (r.data?.avatar_path as string | null) ?? null;
  };
  return {
    async save(userId, bytes) {
      const old = await currentPath(userId);
      const path = `${userId}/${randomUUID()}.jpg`;
      const up = await sb.storage.from(BUCKET).upload(path, bytes, { contentType: "image/jpeg", upsert: false });
      if (up.error) throw new Error("avatar store: upload failed");
      const upd = await sb.from("profiles").update({ avatar_path: path }).eq("id", userId).select("id");
      if (upd.error || !upd.data?.length) {
        await sb.storage.from(BUCKET).remove([path]);
        throw new Error("avatar store: profile update failed");
      }
      if (old && old !== path) await sb.storage.from(BUCKET).remove([old]);
      return avatarUrlFor(userId, path)!;
    },
    async remove(userId) {
      const old = await currentPath(userId);
      const upd = await sb.from("profiles").update({ avatar_path: null }).eq("id", userId);
      if (upd.error) throw new Error("avatar store: profile update failed");
      if (old) await sb.storage.from(BUCKET).remove([old]);
    },
    async read(userId) {
      const path = await currentPath(userId);
      if (!path) return null;
      const r = await sb.storage.from(BUCKET).download(path); // storage RLS: avatars_read
      if (r.error || !r.data) return null;
      return new Uint8Array(await r.data.arrayBuffer());
    },
    async urls(ids) {
      const out = new Map<string, string>();
      const unique = [...new Set(ids)];
      if (!unique.length) return out;
      const r = await admin().from("profiles").select("id, avatar_path").in("id", unique).not("avatar_path", "is", null);
      if (r.error) return out; // photos are decoration: fall back to initials
      for (const row of r.data ?? []) { const u = avatarUrlFor(row.id as string, row.avatar_path as string); if (u) out.set(row.id as string, u); }
      return out;
    },
    async isStaff(userId) {
      const r = await admin().from("user_roles").select("role").eq("user_id", userId).in("role", STAFF_ROLES);
      return !r.error && (r.data?.length ?? 0) > 0;
    },
  };
}
