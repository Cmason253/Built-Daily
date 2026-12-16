import type { Metadata } from "next";
import { TeamManager } from "@/components/team/team-manager";
import { loadTeam } from "@/lib/dal/team";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage() {
  const view = await loadTeam();
  return (
    <div className="space-y-6 animate-fade-up">
      <header>
        <p className="eyebrow">Administrator</p>
        <h1 className="display mt-2 text-2xl">Team</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">Invite mentors, choose which clients each one coaches, and turn access off when someone leaves.</p>
      </header>
      <TeamManager view={view} />
    </div>
  );
}
