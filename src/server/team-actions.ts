"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/viewer";
import { env } from "@/lib/config/env";
import { getRepository } from "@/lib/repo";
import { getStripe, stripeConfigured } from "@/lib/payments/stripe";
import { getTeamStore, TeamUserError } from "@/lib/team/store";
import { failure, UserFacingError, type ActionResult } from "./shared";

/**
 * Team management: administrator only. Invites a mentor, moves clients between mentors, and turns a
 * mentor's access off or on. Audits carry ids only (never names or emails).
 */

async function adminGuard() {
  const viewer = await requireStaff();
  if (!viewer.isAdmin) throw new UserFacingError("Only the administrator can manage the team.");
  return { viewer, repo: await getRepository(), store: await getTeamStore() };
}

const fail = (e: unknown, scope: string): ActionResult => failure(e instanceof TeamUserError ? new UserFacingError(e.message) : e, scope);

function refresh() {
  revalidatePath("/mentor", "layout");
}

async function origin(): Promise<string> {
  if (env.NEXT_PUBLIC_SITE_URL) return env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

const inviteSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the mentor's full name.").max(120),
  email: z.string().trim().toLowerCase().max(320).pipe(z.email("Enter a valid email address.")),
  timezone: z.string().trim().min(1).max(64).default("America/Los_Angeles"),
});

export async function inviteMentor(input: z.input<typeof inviteSchema>): Promise<ActionResult> {
  try {
    const v = inviteSchema.parse(input);
    const { viewer, repo, store } = await adminGuard();
    const { userId, invited } = await store.inviteMentor(viewer.id, { ...v, redirectTo: `${await origin()}/auth/confirm?next=${encodeURIComponent("/auth/update-password?welcome=1")}` });
    await repo.writeAudit({ actorId: viewer.id, action: "team.mentor_invited", entityType: "user_roles", entityId: userId, clientId: null });
    refresh();
    return { ok: true, message: invited ? "Invite sent. They'll get an email to set their password." : "Mentor access added to their existing login." };
  } catch (e) {
    return fail(e, "team invite");
  }
}

export async function assignClientMentor(input: { clientId: string; mentorId: string }): Promise<ActionResult> {
  try {
    const { clientId, mentorId } = z.object({ clientId: z.uuid(), mentorId: z.uuid() }).parse(input);
    const { viewer, repo, store } = await adminGuard();
    await store.assignClient(clientId, mentorId);
    await repo.writeAudit({ actorId: viewer.id, action: "team.client_assigned", entityType: "mentor_client_assignments", entityId: mentorId, clientId });
    refresh();
    return { ok: true, message: "Client reassigned." };
  } catch (e) {
    return fail(e, "team assign");
  }
}

export async function setMentorActive(input: { userId: string; active: boolean }): Promise<ActionResult> {
  try {
    const { userId, active } = z.object({ userId: z.uuid(), active: z.boolean() }).parse(input);
    const { viewer, repo, store } = await adminGuard();
    const moved = await store.setActive(viewer.id, userId, active);
    await repo.writeAudit({ actorId: viewer.id, action: active ? "team.mentor_reactivated" : "team.mentor_deactivated", entityType: "profiles", entityId: userId, clientId: null });
    refresh();
    if (active) return { ok: true, message: "Access turned back on. Reassign clients to them below." };
    return { ok: true, message: moved ? `Access turned off. ${moved} client${moved === 1 ? "" : "s"} moved back to you.` : "Access turned off." };
  } catch (e) {
    return fail(e, "team access");
  }
}

/**
 * Remove a client: login off, hidden everywhere, unpaid installments cancelled (in the database and in
 * Stripe). Records and payment history stay. Restore turns the login back on; cancelled billing stays off.
 */
export async function setClientRemoved(input: { clientId: string; removed: boolean }): Promise<ActionResult> {
  try {
    const { clientId, removed } = z.object({ clientId: z.uuid(), removed: z.boolean() }).parse(input);
    const { store } = await adminGuard();
    const subs = await store.setClientActive(clientId, !removed);
    let stripeFailed = 0;
    if (removed && subs.length && stripeConfigured()) {
      const stripe = getStripe();
      for (const id of subs) {
        try { await stripe.subscriptions.cancel(id); } catch { stripeFailed++; }
      }
    }
    refresh();
    if (!removed) return { ok: true, message: "Client restored. They can sign in again. Set up a new plan if they're paying again." };
    if (stripeFailed) return { ok: true, message: `Client removed, but ${stripeFailed} Stripe payment plan couldn't be cancelled. Cancel it in your Stripe dashboard.` };
    return { ok: true, message: subs.length ? "Client removed. Their remaining payments are cancelled and they can no longer sign in." : "Client removed. They can no longer sign in." };
  } catch (e) {
    return fail(e, "client remove");
  }
}
