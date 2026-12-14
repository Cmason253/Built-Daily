import { ArrowLeft, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { WeekEditor } from "@/components/program/week-editor";
import { itemProgress } from "@/components/program/week-view";
import { EmptyState } from "@/components/ui/empty-state";
import { getClientDetail } from "@/lib/dal/mentor";
import { addDays, formatDateKey } from "@/lib/domain/dates";
import { BookOpen } from "lucide-react";

export const metadata: Metadata = { title: "Client program" };

export default async function ClientProgramPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const d = await getClientDetail(clientId);
  const { data, summary: s } = d;
  const current = s.position?.started ? s.position.week : 1;
  return (
    <div className="space-y-6 animate-fade-up">
      <Link href={`/mentor/clients/${clientId}`} className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg"><ArrowLeft className="size-3.5" /> {s.name}</Link>
      <header>
        <p className="eyebrow">Program</p>
        <h1 className="display mt-2 text-2xl">{s.firstName}&apos;s eight weeks</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">Customise any week for {s.firstName}: lessons, assignments, links and personal action items. {s.firstName} sees everything except your private notes.</p>
      </header>
      {!data.enrollment ? (
        <EmptyState icon={BookOpen} title="No active enrollment" />
      ) : (
        <div className="space-y-3">
          {data.programWeeks.map((w) => {
            const p = itemProgress(w, data.weekItemCompletions ?? []);
            const from = addDays(data.enrollment!.startDate, (w.weekNumber - 1) * 7);
            return (
              <details key={w.weekNumber} open={w.weekNumber === current} className="rounded-[var(--radius-card)] border border-line bg-card" aria-label={`Week ${w.weekNumber}`}>
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <span>
                    <span className="mr-3 text-xs text-gold tabular">W{w.weekNumber}</span>
                    <span className="text-sm font-medium">{w.title}</span>
                    {w.weekNumber === current && <span className="ml-2 rounded-full bg-gold-soft px-2 py-0.5 text-[0.6rem] uppercase tracking-wider text-gold">This week</span>}
                    {w.customized && <span className="ml-2 rounded-full border border-line px-2 py-0.5 text-[0.6rem] uppercase tracking-wider text-muted">Customised</span>}
                  </span>
                  <span className="flex items-center gap-3 text-xs text-muted">
                    {w.mentorNotes && <Lock className="size-3" aria-label="Has private notes" />}
                    {p.total > 0 && <span className="tabular">{p.done}/{p.total} done</span>}
                    <span>{formatDateKey(from)}</span>
                  </span>
                </summary>
                <div className="border-t border-line px-5 py-5">
                  <WeekEditor key={JSON.stringify(w)} week={w} mode="client" clientId={clientId} />
                </div>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}
