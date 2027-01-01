import "server-only";
import { notFound } from "next/navigation";
import { requireStaff } from "../auth/viewer";
import { avatarUrls } from "./avatar";
import { getTeamStore, type TeamClient, type TeamMember } from "../team/store";

export interface TeamView {
  viewerId: string;
  members: (TeamMember & { clientCount: number; avatarUrl: string | null })[];
  clients: TeamClient[];
}

/** Administrator only; mentors get "not found". */
export async function loadTeam(): Promise<TeamView> {
  const viewer = await requireStaff();
  if (!viewer.isAdmin) notFound();
  const store = await getTeamStore();
  const [members, clients] = await Promise.all([store.listMembers(), store.listClients()]);
  const photos = await avatarUrls(members.map((m) => m.id));
  return {
    viewerId: viewer.id,
    members: members
      .map((m) => ({ ...m, avatarUrl: photos.get(m.id) ?? null, clientCount: clients.filter((c) => c.mentorId === m.id && !c.removed).length }))
      .sort((a, b) => Number(b.isAdmin) - Number(a.isAdmin) || Number(b.active) - Number(a.active) || a.fullName.localeCompare(b.fullName)),
    clients,
  };
}
