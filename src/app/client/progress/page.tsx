import type { Metadata } from "next";
import Link from "next/link";
import { AssessmentCompare } from "@/components/assessments/assessment-compare";
import { CompletionBars } from "@/components/charts/charts";
import { BodyPanel } from "@/components/body/body-panel";
import { getViewer } from "@/lib/auth/viewer";
import { loadBody } from "@/lib/dal/body";
import { getClientHome } from "@/lib/dal/client";
import { hasConsent } from "@/lib/domain/agreements";
import { getRepository } from "@/lib/repo";
import { ASSESSMENT_DISCLAIMER, ASSESSMENT_KINDS, currentAssessment } from "@/lib/domain/assessments";
import { formatDateKey } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Progress" };

export default async function ProgressPage() {
  const h = await getClientHome();
  const viewer = (await getViewer())!;
  const [body, consents] = await Promise.all([
    loadBody(viewer, viewer.id, h.data.clientProfile.weightFeaturesEnabled),
    (await getRepository()).listConsents(viewer.id),
  ]);
  const s = h.summary;
  const open = currentAssessment(h.data.assessments, h.today);
  const upcoming = h.data.assessments.filter((a) => !a.completedAt && a.id !== open?.id).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return (
    <div className="space-y-6 animate-fade-up">
      <header><p className="eyebrow">Your progress</p><h1 className="display mt-2 text-2xl">Progress</h1></header>
      <section className="grid grid-cols-3 gap-2">
        {[["Mind", s.mind7d], ["Body", s.body7d], ["Purpose", s.purpose7d]].map(([label, v]) => (
          <div key={label as string} className="rounded-xl border border-line bg-card p-3 text-center">
            <p className="text-[0.6rem] uppercase tracking-[0.16em] text-muted">{label}</p>
            <p className="display tabular mt-1 text-xl">{v === null ? "—" : `${v}%`}</p>
            <p className="text-[0.6rem] text-subtle">last 7 days</p>
          </div>
        ))}
      </section>
      <section className="rounded-2xl border border-line bg-card p-5">
        <h2 className="display text-sm">Consistency by week</h2>
        <p className="mt-1 text-xs text-muted">Share of scheduled commitments completed. Rest days don&apos;t count against you.</p>
        <div className="mt-4"><CompletionBars ariaLabel="Weekly completion" data={h.weeklySeries.map((w) => ({ label: w.label, pct: w.pct }))} /></div>
      </section>
      <section className="rounded-2xl border border-line bg-card p-5" aria-labelledby="body-heading">
        <h2 id="body-heading" className="display text-sm">Body stats</h2>
        <p className="mt-1 mb-4 text-xs text-muted">Optional, self-reported and private to you and your mentor. Change or remove anything any time.</p>
        <BodyPanel body={body} hasPhotoConsent={hasConsent(consents, "progress_photos")} />
      </section>
      <section className="rounded-2xl border border-line bg-card p-5">
        <h2 className="display text-sm">Self-assessment</h2>
        <p className="mt-1 text-xs text-muted">{ASSESSMENT_DISCLAIMER}</p>
        {open && (
          <Link href={`/client/assessment/${open.id}`} className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-gold/30 bg-gold-soft px-4 py-3 text-sm hover:border-gold/60">
            <span>{ASSESSMENT_KINDS[open.kind].label} is ready</span><span className="text-xs font-semibold text-gold">Start →</span>
          </Link>
        )}
        <div className="mt-4">
          <AssessmentCompare assessments={h.data.assessments} emptyText="Complete your baseline self-assessment to see this." />
        </div>
        {upcoming.length > 0 && (
          <p className="mt-4 text-xs text-muted">Next: {upcoming.map((a) => `${ASSESSMENT_KINDS[a.kind].short} on ${formatDateKey(a.dueDate)}`).join(" · ")}</p>
        )}
      </section>
    </div>
  );
}
