import { CheckCircle2, Circle, Target } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress";
import { getClientHome } from "@/lib/dal/client";
import { formatDateKey } from "@/lib/domain/dates";
import { PILLAR_LABELS } from "@/lib/domain/types";

export const metadata: Metadata = { title: "Goals" };

export default async function GoalsPage() {
  const h = await getClientHome();
  const goals = h.data.goals.filter((g) => g.status !== "dropped");
  return (
    <div className="space-y-6 animate-fade-up">
      <header><p className="eyebrow">Purpose</p><h1 className="display mt-2 text-2xl">Goals</h1></header>
      {goals.length === 0 && <EmptyState icon={Target} title="No goals yet" description="You'll set these with your mentor during onboarding." />}
      <ul className="space-y-4">
        {goals.map((g) => (
          <li key={g.id} className="rounded-2xl border border-line bg-card p-5">
            <p className="eyebrow !text-gold">{PILLAR_LABELS[g.pillar]}{g.isPrimary && " · Primary"}</p>
            <h2 className="display mt-2 text-base">{g.title}</h2>
            {g.why && <p className="mt-1 text-sm text-muted">Why: {g.why}</p>}
            <div className="mt-4 flex items-center gap-3"><ProgressBar value={g.progressPct} label={`${g.title} progress`} /><span className="tabular text-xs text-muted">{g.progressPct}%</span></div>
            {g.targetDate && <p className="mt-2 text-[0.7rem] text-subtle">Target {formatDateKey(g.targetDate, { month: "long", day: "numeric" })}</p>}
            <ul className="mt-4 space-y-2">
              {g.milestones.map((m) => (
                <li key={m.id} className="flex items-center gap-2.5 text-sm">
                  {m.completedAt ? <CheckCircle2 className="size-4 text-gold" /> : <Circle className="size-4 text-line-strong" />}
                  <span className={m.completedAt ? "text-muted line-through" : ""}>{m.title}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}
