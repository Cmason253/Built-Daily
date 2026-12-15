import type { Metadata } from "next";
import { CalendarClock, Plus } from "lucide-react";
import Link from "next/link";
import { PipelineBoard } from "@/components/crm/board";
import { AddLeadDialog } from "@/components/crm/lead-forms";
import { Button } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth/viewer";
import { loadPipeline } from "@/lib/dal/crm";
import { formatCents } from "@/lib/domain/crm";
import { formatDateKey } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Pipeline · BUILT DAILY" };

const pct = (v: number | null) => (v === null ? "–" : `${v}%`);

export default async function PipelinePage() {
  const viewer = await requireStaff();
  const p = await loadPipeline(viewer);
  const stats = [
    { label: "Open leads", value: String(p.openCount) },
    { label: "Follow-ups due", value: String(p.followUpsDue.length), warn: p.followUpsDue.length > 0 },
    { label: "Open pipeline", value: formatCents(p.openValueCents) },
    { label: "Lead → enrolled", value: pct(p.funnel.leadToEnrolled) },
  ];
  const steps = [
    { label: "Leads", n: p.funnel.total, rate: null as string | null },
    { label: "Contacted", n: p.funnel.contacted, rate: null },
    { label: "Discovery", n: p.funnel.discovery, rate: pct(p.funnel.leadToDiscovery) },
    { label: "Enrolled", n: p.funnel.enrolled, rate: pct(p.funnel.discoveryToEnrolled) },
  ];
  return (
    <div className="space-y-6 animate-fade-up">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Sales</p>
          <h1 className="display mt-1 text-2xl md:text-3xl">Pipeline</h1>
          <p className="mt-1 text-sm text-muted">Every lead from the website, enrollment and your own outreach. Drag cards between stages.</p>
        </div>
        <AddLeadDialog><Button variant="primary"><Plus />Add lead</Button></AddLeadDialog>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border border-line bg-card px-4 py-3.5">
            <p className="text-xs text-muted">{s.label}</p>
            <p className={`display mt-1 text-2xl ${s.warn ? "text-warning" : ""}`}>{s.value}</p>
          </div>
        ))}
      </div>

      <section aria-label="Conversion" className="rounded-2xl border border-line bg-card p-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold">Conversion</h2>
          <p className="text-[11px] text-muted">Counts each lead by the furthest stage it reached</p>
        </div>
        <ol className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {steps.map((s) => (
            <li key={s.label}>
              <div className="flex items-baseline justify-between text-xs"><span className="text-muted">{s.label}</span>{s.rate && <span className="text-gold">{s.rate}</span>}</div>
              <p className="display mt-0.5 text-xl">{s.n}</p>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-elevated">
                <div className="h-full rounded-full bg-gold" style={{ width: `${p.funnel.total ? Math.round((s.n / p.funnel.total) * 100) : 0}%` }} />
              </div>
            </li>
          ))}
        </ol>
      </section>

      {p.followUpsDue.length > 0 && (
        <section aria-label="Follow-ups due" className="rounded-2xl border border-warning/30 bg-warning-soft p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-warning"><CalendarClock className="size-4" />Follow up today</h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {p.followUpsDue.map((l) => (
              <li key={l.id}>
                <Link href={`/mentor/pipeline/${l.id}`} className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1.5 text-xs hover:border-gold/50">
                  <span className="font-medium">{l.fullName}</span>
                  <span className="text-muted">{l.nextFollowUpOn === p.today ? "today" : `since ${formatDateKey(l.nextFollowUpOn!)}`}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <PipelineBoard columns={p.columns} />
    </div>
  );
}
