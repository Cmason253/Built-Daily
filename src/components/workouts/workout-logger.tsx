"use client";

import { CheckCircle2, Trophy } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDateKey } from "@/lib/domain/dates";
import { describeItem, formatSet, isTimedCardio, type PlannedWorkout, type SetLog } from "@/lib/domain/workouts";
import { logPlannedWorkout } from "@/server/workout-actions";
import { ExerciseHowTo } from "./exercise-demo";

type Entry = { reps: string; weight: string };

const num = (v: string) => (v.trim() === "" || Number.isNaN(Number(v)) ? null : Number(v));

/** Today's planned workout as a set-by-set checklist. Shows what they did last time for each lift. */
export function WorkoutLogger({ workout, last, loggedToday, info = {} }: { workout: PlannedWorkout; last: Record<string, { on: string; sets: SetLog[] }>; loggedToday: boolean; info?: Record<string, { instructions: string | null; videoUrl: string | null }> }) {
  const [entries, setEntries] = useState<Entry[][]>(() => workout.items.map((i) => Array.from({ length: i.sets }, () => ({ reps: "", weight: "" }))));
  const [duration, setDuration] = useState(() => (workout.items.every(isTimedCardio) ? String(workout.items.reduce((m, i) => m + parseInt(i.reps, 10), 0)) : ""));
  const [effort, setEffort] = useState("");
  const [done, setDone] = useState(false);
  const { pending, run } = useAction();
  const update = (i: number, s: number, patch: Partial<Entry>) =>
    setEntries(entries.map((row, a) => (a === i ? row.map((e, b) => (b === s ? { ...e, ...patch } : e)) : row)));

  if (done || loggedToday) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-gold/25 bg-gold-soft p-4 text-sm text-gold">
        <CheckCircle2 className="size-5 shrink-0" /> {workout.name} logged for today. Recovery counts too.
      </div>
    );
  }

  return (
    <form className="space-y-3" onSubmit={(e) => {
      e.preventDefault();
      const sets = workout.items.flatMap((it, i) => entries[i].map((en, s) => ({ exerciseId: it.exerciseId, setNumber: s + 1, reps: num(en.reps), weightLb: num(en.weight) })))
        .filter((x) => x.reps !== null || x.weightLb !== null)
        .map((x) => ({ ...x, reps: x.reps === null ? null : Math.round(x.reps) }));
      run(() => logPlannedWorkout({ durationMinutes: num(duration) ? Math.round(num(duration)!) : null, perceivedEffort: num(effort) ? Math.round(num(effort)!) : null, sets }), { onSuccess: () => setDone(true) });
    }}>
      <p className="text-sm font-medium">{workout.name}</p>
      <ol className="space-y-3">
        {workout.items.map((it, i) => {
          const prev = last[it.exerciseId];
          return (
            <li key={`${it.exerciseId}-${i}`} className="rounded-2xl border border-line bg-card p-4" data-testid="log-exercise">
              <div className="flex items-center gap-3">
                <ExerciseHowTo name={it.name} instructions={info[it.exerciseId]?.instructions} videoUrl={info[it.exerciseId]?.videoUrl} />
                <div className="flex min-w-0 flex-1 items-baseline justify-between gap-3">
                  <p className="min-w-0 text-sm font-semibold">{it.name}</p>
                  <p className="shrink-0 text-xs text-gold tabular">{describeItem(it)}</p>
                </div>
              </div>
              {it.notes && <p className="mt-0.5 text-xs text-muted">{it.notes}</p>}
              {prev && <p className="mt-1 text-[0.7rem] text-subtle">Last time ({formatDateKey(prev.on, { month: "short", day: "numeric" })}): {prev.sets.map(formatSet).join(", ")}</p>}
              {isTimedCardio(it) ? (
                <p className="mt-2 text-xs text-muted">No sets to log. Do the time, then add your total minutes below.</p>
              ) : <div className="mt-3 space-y-2">
                {entries[i].map((en, s) => (
                  <div key={s} className="grid grid-cols-[2.5rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2">
                    <span className="text-xs text-muted">Set {s + 1}</span>
                    <Input aria-label={`${it.name} set ${s + 1} weight`} type="number" inputMode="decimal" min={0} max={2000} step="any" placeholder="lb" value={en.weight} onChange={(e) => update(i, s, { weight: e.target.value })} className="h-9" />
                    <Input aria-label={`${it.name} set ${s + 1} reps`} type="number" inputMode="numeric" min={0} max={1000} placeholder="reps" value={en.reps} onChange={(e) => update(i, s, { reps: e.target.value })} className="h-9" />
                  </div>
                ))}
              </div>}
            </li>
          );
        })}
      </ol>
      <div className="grid grid-cols-2 gap-3 rounded-2xl border border-line bg-card p-4">
        <label className="text-xs text-muted">Minutes
          <Input aria-label="Workout minutes" type="number" inputMode="numeric" min={1} max={600} value={duration} onChange={(e) => setDuration(e.target.value)} className="mt-1 h-9" />
        </label>
        <label className="text-xs text-muted">Effort (1–10)
          <Input aria-label="Workout effort" type="number" inputMode="numeric" min={1} max={10} value={effort} onChange={(e) => setEffort(e.target.value)} className="mt-1 h-9" />
        </label>
      </div>
      <p className="flex items-center gap-1.5 text-[0.7rem] text-subtle"><Trophy className="size-3 text-gold" /> Beat your best weight on a lift and it&apos;s marked as a personal record. Leave sets you skipped blank.</p>
      <Button type="submit" variant="primary" className="w-full" disabled={pending}>{pending ? "Saving…" : "Log workout"}</Button>
    </form>
  );
}
