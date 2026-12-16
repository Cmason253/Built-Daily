import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { dataMode, env } from "../config/env";
import type { Profile, Role } from "../domain/types";
import { getRepository } from "../repo";
import { createSupabaseServerClient } from "../supabase/server";
import { DEMO_SESSION_COOKIE, verifyDemoSession } from "./demo-session";

export interface Viewer {
  id: string;
  profile: Profile;
  roles: Role[];
  isAdmin: boolean;
  /** Can coach (mentor or super_admin). */
  isStaff: boolean;
  isClient: boolean;
  mode: "demo" | "supabase";
}

const g = globalThis as unknown as { __bdDemoSecret?: string };

/** Demo secret: configured, or a random per-process secret (sessions end on restart). */
export function demoSecret(): string {
  if (env.DEMO_SESSION_SECRET) return env.DEMO_SESSION_SECRET;
  if (!g.__bdDemoSecret) {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    g.__bdDemoSecret = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return g.__bdDemoSecret;
}

async function resolveUserId(): Promise<{ userId: string; needsMfa: boolean } | null> {
  if (dataMode() === "demo") {
    const token = (await cookies()).get(DEMO_SESSION_COOKIE)?.value;
    const payload = await verifyDemoSession(token, demoSecret());
    return payload ? { userId: payload.sub, needsMfa: false } : null;
  }
  const sb = await createSupabaseServerClient();
  // getClaims() verifies the JWT signature; never trust getSession() alone on the server.
  const { data, error } = await sb.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  const aal = (data.claims as { aal?: string }).aal;
  return { userId: data.claims.sub, needsMfa: aal !== "aal2" };
}

/** Current viewer or null. Cached per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const resolved = await resolveUserId();
  if (!resolved) return null;
  const repo = await getRepository();
  const profile = await repo.getProfile(resolved.userId);
  if (!profile) return null;
  // Access turned off by an administrator: treat as signed out (RLS already denies their data).
  if (profile.deactivatedAt) return null;
  const roles = profile.roles;
  const isAdmin = roles.includes("super_admin");
  // Staff (administrators and mentors) must use MFA in Supabase mode (TOTP, AAL2): they can read
  // many clients' private data. Clients sign in with email and password only.
  if ((isAdmin || roles.includes("mentor")) && resolved.needsMfa && dataMode() === "supabase") redirect("/auth/mfa");
  return {
    id: profile.id,
    profile,
    roles,
    isAdmin,
    isStaff: isAdmin || roles.includes("mentor"),
    isClient: roles.includes("client"),
    mode: dataMode(),
  };
});

export async function requireViewer(): Promise<Viewer> {
  const v = await getViewer();
  if (!v) redirect("/login");
  return v;
}

export async function requireStaff(): Promise<Viewer> {
  const v = await requireViewer();
  if (!v.isStaff) redirect(v.isClient ? "/client" : "/login");
  return v;
}

export async function requireClient(): Promise<Viewer> {
  const v = await requireViewer();
  if (!v.isClient) redirect(v.isStaff ? "/mentor" : "/login");
  return v;
}

export function homePathFor(v: Pick<Viewer, "isStaff" | "isClient">) {
  return v.isStaff ? "/mentor" : v.isClient ? "/client" : "/login";
}
