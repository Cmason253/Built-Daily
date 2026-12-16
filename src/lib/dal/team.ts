import "server-only";
import { notFound } from "next/navigation";
import { requireStaff } from "../auth/viewer";
import { getTeamStore, type TeamClient, type TeamMember } from "../team/store";

export interface TeamView {
  viewerId: string;
  members: (TeamMember & { clientCount: number })[];
  clients: TeamClient[];
}

/** Administrator only; mentors get "not found". */
export async function loadTeam(): Promise<TeamView> {
  const viewer = await requireStaff();
  if (!viewer.isAdmin) notFound();
  const store = await getTeamStore();
  const [members, clients] = await Promise.all([store.listMembers(), store.listClients()]);
  return {
    viewerId: viewer.id,
    members: members
      .map((m) => ({ ...m, clientCount: clients.filter((c) => c.mentorId === m.id).length }))
      .sort((a, b) => Number(b.isAdmin) - Number(a.isAdmin) || Number(b.active) - Number(a.active) || a.fullName.localeCompare(b.fullName)),
    clients,
  };
}
