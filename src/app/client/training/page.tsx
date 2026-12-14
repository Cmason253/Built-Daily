import { Dumbbell } from "lucide-react";
import type { Metadata } from "next";
import { CommitmentItem } from "@/components/client/commitment-item";
import { EmptyState } from "@/components/ui/empty-state";
import { getClientHome } from "@/lib/dal/client";
import { indexCompletions, itemsForDay } from "@/lib/domain/accountability";
import { addDays, dateRange, formatDateKey, startOfWeek } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Training" };

export default async function TrainingPage() {
  const h = await getClientHome();
  const workouts = h.data.habits.filter((x) => x.isWorkout);
  const idx = indexCompletions(h.data.completions);
  const week = dateRange(startOfWeek(h.today), addDays(startOfWeek(h.today), 6));
  const todays = itemsForDay(workouts, idx, h.data.restDays, h.today);
  const history = [...h.data.workouts].sort((a, b) => b.performedOn.localeCompare(a.performedOn)).slice(0, 10);
  return (
    <div className="space-y-6 animate-fade-up">
      <header><p className="eyebrow">Body</p><h1 className="display mt-2 text-2xl">Training</h1></header>

      <section className="rounded-2xl border border-line bg-card p-5">
        <h2 className="display text-sm">This week</h2>
        <ol className="mt-4 grid grid-cols-7 gap-1.5 text-center">
          {week.map((day) => {
            const items = itemsForDay(workouts, idx, h.data.restDays, day);
            const done = items.some((i) => i.completion?.status === "completed");
            const rest = items.some((i) => i.isRestDay);
            const scheduled = items.length > 0;
            return (
              <li key={day} className={`rounded-lg border py-2 ${day === h.today ? "border-gold/50" : "border-line"} ${done ? "bg-gold-soft" : "bg-surface"}`}>
                <p className="text-[0.6rem] uppercase text-muted">{formatDateKey(day, { weekday: "narrow" })}</p>
                <p className={`mt-1 text-xs ${done ? "text-gold" : scheduled ? "text-fg" : "text-subtle"}`}>{done ? "✓" : rest ? "Rest" : scheduled ? "•" : "–"}</p>
              </li>
            );
          })}
        </ol>
        <p className="mt-3 text-[0.7rem] text-subtle">• scheduled · ✓ logged · Rest = planned recovery</p>
      </section>

      <section>
        <h2 className="display mb-3 text-sm">Today</h2>
        {todays.length ? <ul className="space-y-2">{todays.map((i) => <CommitmentItem key={i.habit.id} item={i} date={h.today} />)}</ul> : <p className="text-sm text-muted">No training scheduled today — recovery counts.</p>}
      </section>

      <section>
        <h2 className="display mb-3 text-sm">History</h2>
        {history.length === 0 ? <EmptyState icon={Dumbbell} title="No workouts logged yet" /> : (
          <ul className="divide-y divide-line rounded-2xl border border-line bg-card px-4">
            {history.map((w) => (
              <li key={w.id} className="flex items-center justify-between py-3 text-sm">
                <span>{w.title}</span>
                <span className="text-xs text-muted">{formatDateKey(w.performedOn, { weekday: "short", month: "short", day: "numeric" })} · {w.durationMinutes} min</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-[0.7rem] text-subtle">Exercise library, sets, reps and personal records arrive in Phase 4.</p>
      </section>
    </div>
  );
}
