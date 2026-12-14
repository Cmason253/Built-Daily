import { AssessmentBars } from "@/components/charts/charts";
import { compareAssessments } from "@/lib/domain/assessments";
import type { Assessment } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

/** Side-by-side self-ratings and the change since baseline. Reported numbers only. */
export function AssessmentCompare({ assessments, height = 300, emptyText }: { assessments: Assessment[]; height?: number; emptyText: string }) {
  const c = compareAssessments(assessments);
  if (!c.hasBaseline) return <p className="text-sm text-muted">{emptyText}</p>;
  const hasChange = c.rows.some((r) => r.change !== null);
  return (
    <div className="space-y-5">
      <AssessmentBars data={c.rows.map(({ area, onboarding, week4, week8 }) => ({ area, onboarding, week4, week8 }))} series={c.series} height={height} />
      {hasChange && (
        <div>
          <p className="text-xs text-muted">Change since baseline ({c.latestKind === "week_8" ? "week 8" : "week 4"} vs. baseline, self-reported)</p>
          <ul className="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-2" aria-label="Change since baseline">
            {c.rows.map((r) => (
              <li key={r.key} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-fg/90">{r.area}</span>
                <span className={cn("tabular text-xs", r.change === null ? "text-subtle" : r.change > 0 ? "text-success" : r.change < 0 ? "text-muted" : "text-muted")}>
                  {r.change === null ? "—" : r.change > 0 ? `+${r.change}` : r.change === 0 ? "±0" : r.change}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
