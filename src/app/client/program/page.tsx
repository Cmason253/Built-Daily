import type { Metadata } from "next";
import { ClientWeekItems } from "@/components/program/client-week";
import { itemProgress } from "@/components/program/week-view";
import { getClientHome } from "@/lib/dal/client";
import { addDays, formatDateKey } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Program" };

export default async function ClientProgramPage() {
  const h = await getClientHome();
  const { data, summary: s } = h;
  const current = s.position?.started ? s.position.week : 1;
  const done = (data.weekItemCompletions ?? []).map((c) => c.itemId);
  return (
    <div className="space-y-6 animate-fade-up">
      <header>
        <p className="eyebrow">Your program</p>
        <h1 className="display mt-2 text-2xl">Eight weeks</h1>
        <p className="mt-1 text-sm text-muted">One focus each week. Check off assignments and action items as you go. Nothing here is graded.</p>
      </header>
      <div className="space-y-3">
        {data.programWeeks.map((w) => {
          const p = itemProgress(w, data.weekItemCompletions ?? []);
          const from = data.enrollment ? addDays(data.enrollment.startDate, (w.weekNumber - 1) * 7) : null;
          return (
            <details key={w.weekNumber} open={w.weekNumber === current} className="rounded-2xl border border-line bg-card" aria-label={`Week ${w.weekNumber}`}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4">
                <span className="min-w-0">
                  <span className="block text-[0.6rem] uppercase tracking-[0.14em] text-gold">
                    Week {w.weekNumber}{w.weekNumber === current ? " · this week" : ""}{from ? ` · ${formatDateKey(from)}` : ""}
                  </span>
                  <span className="mt-0.5 block text-sm font-medium">{w.title}</span>
                </span>
                {p.total > 0 && <span className="tabular shrink-0 text-xs text-muted">{p.done}/{p.total}</span>}
              </summary>
              <div className="space-y-3 border-t border-line p-4">
                <p className="text-xs text-muted">{w.focusAreas.join(" · ")}</p>
                <ClientWeekItems clientId={h.viewer.id} week={w} doneIds={done} />
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}
