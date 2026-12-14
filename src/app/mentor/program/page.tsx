import type { Metadata } from "next";
import { WeekEditor } from "@/components/program/week-editor";
import { WeekItemsList } from "@/components/program/week-view";
import { requireStaff } from "@/lib/auth/viewer";
import { getRepository } from "@/lib/repo";

export const metadata: Metadata = { title: "Program" };

export default async function ProgramTemplatePage() {
  const viewer = await requireStaff();
  const template = await (await getRepository()).getTemplate();
  return (
    <div className="space-y-6 animate-fade-up">
      <header>
        <p className="eyebrow">Program builder</p>
        <h1 className="display mt-2 text-2xl">{template.name}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          The master {template.durationWeeks}-week program. New clients get their own copy when they enroll; customise an individual client&apos;s weeks from their profile.
          {!viewer.isAdmin && " Only the administrator can edit the master program."}
        </p>
      </header>
      <div className="space-y-3">
        {template.weeks.map((w) => (
          <details key={w.weekNumber} aria-label={`Week ${w.weekNumber}`} className="group rounded-[var(--radius-card)] border border-line bg-card">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4">
              <span><span className="mr-3 text-xs text-gold tabular">W{w.weekNumber}</span><span className="text-sm font-medium">{w.title}</span></span>
              <span className="text-xs text-muted">{(w.content ?? []).length} items · {w.focusAreas.length} focus areas</span>
            </summary>
            <div className="border-t border-line px-5 py-5">
              {viewer.isAdmin ? <WeekEditor key={JSON.stringify(w)} week={w} mode="template" /> : (
                <div className="space-y-3"><p className="text-xs text-muted">{w.focusAreas.join(" · ")}</p><WeekItemsList week={w} /></div>
              )}
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
