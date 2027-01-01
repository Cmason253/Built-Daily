import "server-only";
import { randomUUID } from "node:crypto";
import { dataMode } from "../config/env";
import type { Role } from "../domain/types";
import { demoDb } from "../repo/demo";
import { createSupabaseAdminClient } from "../supabase/admin";
import { createSupabaseServerClient } from "../supabase/server";

export interface TeamMember {
  id: string;
  fullName: string;
  email: string;
  roles: Role[];
  isAdmin: boolean;
  active: boolean;
  /** Has finished setting up their login (accepted the invite). Unknown in demo mode = true. */
  joined: boolean;
}

export interface TeamClient {
  id: string;
  fullName: string;
  mentorId: string | null;
  /** Removed by the administrator (migration 40): login off, hidden from lists, records kept. */
  removed: boolean;
}

/**
 * Mentors and client assignments. Administrator only: the action layer checks, and in Supabase mode
 * RLS plus the SECURITY INVOKER functions in migration 26 check again. The service role is used for one
 * thing only: sending the invite email, which needs the Auth admin API.
 */
export interface TeamStore {
  listMembers(): Promise<TeamMember[]>;
  listClients(): Promise<TeamClient[]>;
  /** Creates the login (sending a set-password email) or reuses an existing non-client account. */
  inviteMentor(by: string, input: { fullName: string; email: string; timezone: string; redirectTo: string }): Promise<{ userId: string; invited: boolean }>;
  assignClient(clientId: string, mentorId: string): Promise<void>;
  /** Returns how many clients came back to the administrator when turning access off. */
  setActive(by: string, userId: string, active: boolean): Promise<number>;
  /** Remove (active=false) or restore a client. Returns Stripe subscription ids to cancel. */
  setClientActive(clientId: string, active: boolean): Promise<string[]>;
}

export class TeamUserError extends Error {}

export async function getTeamStore(): Promise<TeamStore> {
  return dataMode() === "supabase" ? supabaseTeamStore() : demoTeamStore();
}

const isStaff = (roles: Role[]) => roles.includes("mentor") || roles.includes("super_admin");

/* ---------------------------------- demo ---------------------------------- */

function demoTeamStore(): TeamStore {
  const db = demoDb();
  const member = (id: string) => db.profiles.find((p) => p.id === id);
  return {
    async listMembers() {
      return db.profiles.filter((p) => isStaff(p.roles)).map((p) => ({
        id: p.id, fullName: p.fullName, email: p.email, roles: p.roles, isAdmin: p.roles.includes("super_admin"), active: !p.deactivatedAt, joined: true,
      }));
    },
    async listClients() {
      return db.profiles.filter((p) => p.roles.includes("client")).map((p) => ({
        id: p.id, fullName: p.fullName, mentorId: db.assignments.find((a) => a.clientId === p.id)?.mentorId ?? null, removed: !!p.deactivatedAt,
      }));
    },
    async inviteMentor(_by, input) {
      const existing = db.profiles.find((p) => p.email.toLowerCase() === input.email.toLowerCase());
      if (existing) {
        if (existing.roles.includes("client")) throw new TeamUserError("That email belongs to a client account. Use a different email for the mentor login.");
        if (isStaff(existing.roles)) throw new TeamUserError("That person is already on your team.");
        existing.roles = [...existing.roles, "mentor"];
        return { userId: existing.id, invited: false };
      }
      const id = randomUUID();
      db.profiles.push({ id, email: input.email, fullName: input.fullName, preferredName: null, timezone: input.timezone, avatarUrl: null, roles: ["mentor"] });
      return { userId: id, invited: true };
    },
    async assignClient(clientId, mentorId) {
      const m = member(mentorId);
      if (!m || !isStaff(m.roles) || m.deactivatedAt) throw new TeamUserError("That mentor isn't active.");
      if (!db.profiles.some((p) => p.id === clientId && p.roles.includes("client"))) throw new TeamUserError("That client no longer exists.");
      db.assignments = db.assignments.filter((a) => a.clientId !== clientId);
      db.assignments.push({ mentorId, clientId });
    },
    async setActive(by, userId, active) {
      const m = member(userId);
      if (userId === by) throw new TeamUserError("You can't turn off your own access.");
      if (!m || !m.roles.includes("mentor")) throw new TeamUserError("That person isn't a mentor.");
      if (m.roles.includes("super_admin")) throw new TeamUserError("Administrators can't be turned off here.");
      if (active) { m.deactivatedAt = null; return 0; }
      m.deactivatedAt = new Date().toISOString();
      let moved = 0;
      for (const a of db.assignments) if (a.mentorId === userId) { a.mentorId = by; moved++; }
      return moved;
    },
    async setClientActive(clientId, active) {
      const c = member(clientId);
      if (!c || !c.roles.includes("client")) throw new TeamUserError("That person isn't a client.");
      if (isStaff(c.roles)) throw new TeamUserError("Team members can't be removed here. Use the Team page.");
      c.deactivatedAt = active ? null : (c.deactivatedAt ?? new Date().toISOString());
      return [];
    },
  };
}

/* -------------------------------- supabase -------------------------------- */

async function supabaseTeamStore(): Promise<TeamStore> {
  const sb = await createSupabaseServerClient();
  const check = <T>(r: { data: T; error: { message: string; code?: string } | null }, what: string): T => {
    if (r.error) {
      // Messages raised by migration 26 are written for people; anything else stays generic.
      if (r.error.code === "42501" || r.error.code === "P0002") throw new TeamUserError(friendly(r.error.message));
      throw new Error(`team store: ${what} failed`);
    }
    return r.data;
  };
  const friendly = (m: string) => ({
    "not permitted": "Only the administrator can manage the team.",
    "you cannot turn off your own access": "You can't turn off your own access.",
    "administrators cannot be turned off here": "Administrators can't be turned off here.",
    "not a mentor": "That person isn't a mentor.",
    "unknown client": "That client no longer exists.",
    "not an active mentor": "That mentor isn't active.",
  } as Record<string, string>)[m] ?? "That change isn't allowed.";

  return {
    async listMembers() {
      const roles = check(await sb.from("user_roles").select("user_id, role").in("role", ["mentor", "super_admin"]), "roles") ?? [];
      const staffIds = [...new Set(roles.map((r) => r.user_id))];
      if (!staffIds.length) return [];
      const profiles = check(await sb.from("profiles").select("id, full_name, email, deactivated_at").in("id", staffIds).order("full_name"), "profiles") ?? [];
      // Whether they've accepted the invite comes from Auth (service role, ids only).
      const joined = new Set<string>();
      try {
        const admin = createSupabaseAdminClient();
        for (const id of staffIds) {
          const u = await admin.auth.admin.getUserById(id);
          if (u.data.user?.last_sign_in_at) joined.add(id);
        }
      } catch { staffIds.forEach((id) => joined.add(id)); }
      return profiles.map((p) => {
        const r = roles.filter((x) => x.user_id === p.id).map((x) => x.role as Role);
        return { id: p.id, fullName: p.full_name, email: p.email, roles: r, isAdmin: r.includes("super_admin"), active: !p.deactivated_at, joined: joined.has(p.id) };
      });
    },
    async listClients() {
      const cps = check(await sb.from("client_profiles").select("client_id"), "clients") ?? [];
      if (!cps.length) return [];
      const ids = cps.map((c) => c.client_id);
      const [profiles, assigns] = await Promise.all([
        sb.from("profiles").select("id, full_name, deactivated_at").in("id", ids).order("full_name"),
        sb.from("mentor_client_assignments").select("client_id, mentor_id").in("client_id", ids).is("ended_at", null).eq("is_primary", true),
      ]);
      const a = check(assigns, "assignments") ?? [];
      return (check(profiles, "client names") ?? []).map((p) => ({ id: p.id, fullName: p.full_name, mentorId: a.find((x) => x.client_id === p.id)?.mentor_id ?? null, removed: !!p.deactivated_at }));
    },
    async inviteMentor(by, input) {
      const email = input.email.toLowerCase();
      const found = check(await sb.from("profiles").select("id").eq("email", email).maybeSingle(), "find profile");
      let userId = found?.id as string | undefined;
      let invited = false;
      if (userId) {
        const r = (check(await sb.from("user_roles").select("role").eq("user_id", userId), "existing roles") ?? []).map((x) => x.role as Role);
        if (r.includes("client")) throw new TeamUserError("That email belongs to a client account. Use a different email for the mentor login.");
        if (isStaff(r)) throw new TeamUserError("That person is already on your team.");
      } else {
        const admin = createSupabaseAdminClient();
        const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { data: { full_name: input.fullName, timezone: input.timezone }, redirectTo: input.redirectTo });
        if (error || !data.user) throw new TeamUserError("The invite email couldn't be sent. Check the address and try again.");
        userId = data.user.id;
        invited = true;
      }
      check(await sb.from("profiles").update({ full_name: input.fullName }).eq("id", userId), "name");
      check(await sb.from("user_roles").insert({ user_id: userId, role: "mentor", granted_by: by }), "grant mentor");
      return { userId, invited };
    },
    async assignClient(clientId, mentorId) {
      check(await sb.rpc("assign_client_mentor", { p_client: clientId, p_mentor: mentorId }), "assign");
    },
    async setActive(_by, userId, active) {
      return Number(check(await sb.rpc("set_staff_active", { p_user: userId, p_active: active }), "set active") ?? 0);
    },
    async setClientActive(clientId, active) {
      return ((check(await sb.rpc("set_client_active", { p_client: clientId, p_active: active }), "client access") ?? []) as string[]);
    },
  };
}
