import type { Metadata } from "next";
import { AssessmentBars, CompletionBars } from "@/components/charts/charts";
import { getClientHome } from "@/lib/dal/client";
import { ASSESSMENT_AREAS } from "@/lib/domain/types";

export const metadata: Metadata = { title: "Progress" };

export default async function ProgressPage() {
  const h = await getClientHome();
  const s = h.summary;
  const onboarding = h.data.assessments.find((a) => a.kind === "onboarding" && a.completedAt);
  const week4 = h.data.assessments.find((a) => a.kind === "week_4" && a.completedAt);
  const rows = ASSESSMENT_AREAS.map((a) => ({ area: a.label, onboarding: onboarding?.scores[a.key] ?? null, week4: week4?.scores[a.key] ?? null }));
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
      <section className="rounded-2xl border border-line bg-card p-5">
        <h2 className="display text-sm">Self-assessment</h2>
        <p className="mt-1 text-xs text-muted">A non-clinical coaching self-assessment — your own 1–10 ratings at onboarding, week 4 and week 8.</p>
        <div className="mt-4">
          {onboarding ? <AssessmentBars data={rows} height={300} series={[{ key: "onboarding", label: "Onboarding", color: "#5a5a5a" }, ...(week4 ? [{ key: "week4", label: "Week 4", color: "#c5a76d" }] : [])]} /> : <p className="text-sm text-muted">Complete your onboarding assessment to see this.</p>}
        </div>
        {s.overdueAssessment && <p className="mt-3 text-xs text-warning">Your week-four self-assessment is ready. Your mentor can complete it with you on your next call.</p>}
      </section>
    </div>
  );
}
