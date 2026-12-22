import { Dumbbell, Trophy } from "lucide-react";
import type { Metadata } from "next";
import { BodyTabs } from "@/components/client/body-tabs";
import { CommitmentItem } from "@/components/client/commitment-item";
import { EmptyState } from "@/components/ui/empty-state";
import { WorkoutLogger } from "@/components/workouts/workout-logger";
import { getClientHome } from "@/lib/dal/client";
import { loadClientWorkouts, todaysWorkoutLink } from "@/lib/dal/workouts";
import { indexCompletions, itemsForDay } from "@/lib/domain/accountability";
import { addDays, dateRange, formatDateKey, startOfWeek } from "@/lib/domain/dates";
import { formatSet } from "@/lib/domain/workouts";

export const metadata: Metadata = { title: "Training" };

export default async function TrainingPage() {
  const h = await getClientHome();
  const workouts = h.data.habits.filter((x) => x.isWorkout);
  const idx = indexCompletions(h.data.completions);
  const week = dateRange(startOfWeek(h.today), addDays(startOfWeek(h.today), 6));
  const todays = itemsForDay(workouts, idx, h.data.restDays, h.today);
  const wv = await loadClientWorkouts(h.viewer, h.viewer.id);
  const workoutLink = todaysWorkoutLink(wv, "#todays-workout");
  // Logged workouts with sets (workout designer) plus simple logs, newest first, no duplicates.
  const logged = new Map(wv.recent.map((w) => [w.id, w]));
  const history = [
    ...wv.recent,
    ...h.data.workouts.filter((w) => !logged.has(w.id)).map((w) => ({ id: w.id, performedOn: w.performedOn, title: w.title, durationMinutes: w.durationMinutes, perceivedEffort: w.perceivedEffort, sets: [] })),
  ].sort((a, b) => b.performedOn.localeCompare(a.performedOn)).slice(0, 10);
  return (
    <div className="space-y-6 animate-fade-up">
      <header className="space-y-4">
        <div><p className="eyebrow">Body</p><h1 className="display mt-2 text-2xl">Training</h1></div>
        <BodyTabs active="training" />
      </header>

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

      {wv.todays && (
        <section id="todays-workout" aria-labelledby="todays-workout-title" className="scroll-mt-20">
          <h2 id="todays-workout-title" className="display mb-3 text-sm">Today&apos;s workout</h2>
          <WorkoutLogger workout={wv.todays} last={wv.last} loggedToday={wv.loggedToday} info={wv.info} />
        </section>
      )}

      <section>
        <h2 className="display mb-3 text-sm">{wv.todays ? "Today's commitments" : "Today"}</h2>
        {todays.length ? <ul className="space-y-2">{todays.map((i) => <CommitmentItem key={i.habit.id} item={i} date={h.today} workout={workoutLink} />)}</ul> : <p className="text-sm text-muted">No training scheduled today — recovery counts.</p>}
      </section>

      <section>
        <h2 className="display mb-3 text-sm">History</h2>
        {history.length === 0 ? <EmptyState icon={Dumbbell} title="No workouts logged yet" /> : (
          <ul className="divide-y divide-line rounded-2xl border border-line bg-card px-4">
            {history.map((w) => (
              <li key={w.id} className="py-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate">{w.title}</span>
                  <span className="shrink-0 text-xs text-muted">{formatDateKey(w.performedOn, { weekday: "short", month: "short", day: "numeric" })}{w.durationMinutes ? ` · ${w.durationMinutes} min` : ""}</span>
                </div>
                {w.sets.some((x) => x.isPersonalRecord) && (
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-gold">
                    <Trophy className="size-3" aria-hidden />
                    {w.sets.filter((x) => x.isPersonalRecord).map((x) => <span key={`${x.exerciseId}-${x.setNumber}`}>PR: {wv.names[x.exerciseId] ?? "Lift"} {formatSet(x)}</span>)}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
