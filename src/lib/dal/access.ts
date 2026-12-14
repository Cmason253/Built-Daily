import type { Viewer } from "../auth/viewer";
import type { Repository } from "../repo/types";

export class AccessDeniedError extends Error {
  constructor() {
    super("Not found");
    this.name = "AccessDeniedError";
  }
}

/**
 * Application-level authorization (the database enforces the same rules with RLS).
 * Denials are reported as "not found" so the existence of other clients is not revealed.
 */
export async function canCoachClient(viewer: Viewer, clientId: string, repo: Repository): Promise<boolean> {
  if (viewer.isAdmin) return (await repo.listAllClientIds()).includes(clientId);
  if (!viewer.roles.includes("mentor")) return false;
  return (await repo.listClientIdsForMentor(viewer.id)).includes(clientId);
}

export async function canViewClient(viewer: Viewer, clientId: string, repo: Repository): Promise<boolean> {
  if (viewer.id === clientId && viewer.isClient) return true;
  return canCoachClient(viewer, clientId, repo);
}

export async function assertCanCoachClient(viewer: Viewer, clientId: string, repo: Repository) {
  if (!(await canCoachClient(viewer, clientId, repo))) throw new AccessDeniedError();
}

export async function assertCanViewClient(viewer: Viewer, clientId: string, repo: Repository) {
  if (!(await canViewClient(viewer, clientId, repo))) throw new AccessDeniedError();
}

/** Clients the viewer may coach: everyone for the administrator, assigned clients for mentors. */
export async function coachableClientIds(viewer: Viewer, repo: Repository): Promise<string[]> {
  if (viewer.isAdmin) return repo.listAllClientIds();
  if (viewer.roles.includes("mentor")) return repo.listClientIdsForMentor(viewer.id);
  return [];
}
