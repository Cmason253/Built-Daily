import "server-only";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff, requireViewer } from "@/lib/auth/viewer";
import { getNow } from "@/lib/config/env";
import { AccessDeniedError, assertCanCoachClient, canCoachClient, canViewClient } from "@/lib/dal/access";
import { toDateKey } from "@/lib/domain/dates";
import { getRepository } from "@/lib/repo";
import { RepoUserError } from "@/lib/repo/types";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

/** Typed validation failure whose message is safe to show the user. */
export class UserFacingError extends Error {}

/** Staff viewer who may coach this client, plus the repository and the client's "today". */
export async function coachGuard(clientId: string) {
  const viewer = await requireStaff();
  const repo = await getRepository();
  await assertCanCoachClient(viewer, clientId, repo);
  const profile = await repo.getProfile(clientId);
  if (!profile) throw new AccessDeniedError();
  const today = toDateKey(getNow(), profile.timezone);
  return { viewer, repo, profile, today };
}

/** Client themself or their coach. `isCoach` tells the caller which. */
export async function viewGuard(clientId: string) {
  const viewer = await requireViewer();
  const repo = await getRepository();
  if (!(await canViewClient(viewer, clientId, repo))) throw new AccessDeniedError();
  const isCoach = viewer.id !== clientId && (await canCoachClient(viewer, clientId, repo));
  const profile = await repo.getProfile(clientId);
  if (!profile) throw new AccessDeniedError();
  return { viewer, repo, profile, isCoach, today: toDateKey(getNow(), profile.timezone) };
}

export function failure(e: unknown, scope: string): ActionResult {
  if (e instanceof AccessDeniedError) return { ok: false, error: "Not found or not permitted." };
  if (e instanceof UserFacingError || e instanceof RepoUserError) return { ok: false, error: e.message };
  if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message && !e.issues[0].message.startsWith("Invalid") ? e.issues[0].message : "Please check the form and try again." };
  console.error(`${scope} action failed`, e instanceof Error ? e.name : "unknown"); // never log payloads
  return { ok: false, error: "Something went wrong. Please try again." };
}

export function refreshClient(clientId: string) {
  revalidatePath("/mentor");
  revalidatePath("/mentor/clients");
  revalidatePath(`/mentor/clients/${clientId}`, "layout");
  revalidatePath("/client", "layout");
}
