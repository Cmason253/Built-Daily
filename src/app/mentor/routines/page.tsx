import type { Metadata } from "next";
import { RoutineLibrary, type RoutineClientRow } from "@/components/mentor/routine-library";
import { requireStaff } from "@/lib/auth/viewer";
import { getClientsOverview } from "@/lib/dal/mentor";
import { getRoutineStore } from "@/lib/routines/store";

export const metadata: Metadata = { title: "Routines" };

export default async function RoutinesPage() {
  const viewer = await requireStaff();
  const { clients } = await getClientsOverview(); // only clients this viewer coaches
  const store = await getRoutineStore();
  const [templates, drafts] = await Promise.all([store.listTemplates(), store.draftClientIds(clients.map((c) => c.id))]);
  const rows: RoutineClientRow[] = clients
    .map((c) => ({
      id: c.id, name: c.name, initials: c.initials, avatarUrl: c.avatarUrl, completion7d: c.completion7d, missed7d: c.missed7d,
      todayCompleted: c.todayCompleted, todayScheduled: c.todayScheduled, hasDraft: drafts.has(c.id),
    }))
    .sort((a, b) => b.missed7d - a.missed7d || a.name.localeCompare(b.name));

  return (
    <div className="space-y-6 animate-fade-up">
      <header>
        <p className="eyebrow">Daily routines</p>
        <h1 className="display mt-2 text-3xl">Routines</h1>
        <p className="mt-1 text-sm text-muted">Design every client&apos;s day from one place. Templates are copied into each client&apos;s draft, so changes for one client never affect another.</p>
      </header>
      <RoutineLibrary clients={rows} templates={templates} viewerId={viewer.id} isAdmin={viewer.isAdmin} />
    </div>
  );
}
