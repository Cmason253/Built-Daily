"use client";

import { ArrowDown, ArrowUp, Plus, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { muscleTags, QUICK_FILTERS, searchExercises } from "@/lib/domain/exercise-search";
import type { Exercise, WorkoutItem } from "@/lib/domain/workouts";
import { cn } from "@/lib/utils";

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Search the library by name, muscle or equipment ("chest", "legs", "abs", "dumbbells", "bands"), then tap to add. */
export function ExercisePicker({ exercises, onPick }: { exercises: Exercise[]; onPick: (e: Exercise) => void }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => searchExercises(exercises, q), [exercises, q]);
  return (
    <div className="rounded-xl border border-line bg-surface p-3" data-testid="exercise-picker">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
        <Input type="search" aria-label="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: chest, legs, abs, dumbbells, bands…" className="h-10 pl-9" />
      </div>
      <div className="-mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="Quick filters">
        {QUICK_FILTERS.map(([label, query]) => {
          const on = q.trim().toLowerCase() === query;
          return (
            <button key={query} type="button" aria-pressed={on} onClick={() => setQ(on ? "" : query)}
              className={cn("shrink-0 rounded-full border px-3 py-1 text-xs", on ? "border-gold/40 bg-gold-soft text-gold" : "border-line text-muted hover:text-fg")}>{label}</button>
          );
        })}
      </div>
      <p className="mt-2 text-[0.7rem] text-subtle" aria-live="polite">{q.trim() ? `${shown.length} match${shown.length === 1 ? "" : "es"}` : `${exercises.length} exercises`} · tap one to add it</p>
      {shown.length === 0 ? (
        <p className="py-3 text-center text-xs text-muted">No exercises match “{q.trim()}”. Try a muscle (chest, back, legs, abs) or equipment (dumbbells, bands).</p>
      ) : (
        <ul className="mt-1 max-h-60 divide-y divide-line overflow-y-auto" aria-label="Exercise results">
          {shown.map((e) => {
            const tags = muscleTags(e.name).filter((t) => ["chest", "back", "shoulders", "arms", "legs", "abs"].includes(t));
            return (
              <li key={e.id}>
                <button type="button" onClick={() => onPick(e)} aria-label={`Add ${e.name}`} className="flex w-full items-center justify-between gap-3 py-2 text-left hover:text-gold">
                  <span className="min-w-0">
                    <span className="block truncate text-sm">{e.name}</span>
                    <span className="block truncate text-[0.7rem] text-subtle">{[e.equipment, ...tags.map(cap)].filter(Boolean).join(" · ") || cap(e.category)}</span>
                  </span>
                  <Plus className="size-4 shrink-0 text-muted" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Edit a workout's exercise list: pick from the library, set sets × reps, rest and a note; reorder. */
export function ItemsEditor({ items, exercises, onChange }: { items: WorkoutItem[]; exercises: Exercise[]; onChange: (items: WorkoutItem[]) => void }) {
  const set = (i: number, patch: Partial<WorkoutItem>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: -1 | 1) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  const add = (e: Exercise) => onChange([...items, { exerciseId: e.id, name: e.name, sets: 3, reps: e.category === "core" ? "15" : "10", restSeconds: e.category === "core" ? 45 : 90, notes: null }]);
  return (
    <div className="space-y-3">
      {items.length === 0 && <p className="text-xs text-muted">No exercises yet. Search below and tap one to add it.</p>}
      <ol className="space-y-2">
        {items.map((it, i) => (
          <li key={`${it.exerciseId}-${i}`} className="rounded-xl border border-line bg-surface p-3" data-testid="workout-item">
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate text-sm font-medium"><span className="mr-2 text-xs text-gold tabular">{i + 1}</span>{it.name}</p>
              <div className="flex shrink-0 items-center">
                <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`Move ${it.name} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
                <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`Move ${it.name} down`} disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
                <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`Remove ${it.name}`} onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 /></Button>
              </div>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <label className="text-[0.7rem] text-muted">Sets
                <Input aria-label={`${it.name} sets`} type="number" inputMode="numeric" min={1} max={20} value={it.sets} onChange={(e) => set(i, { sets: Number(e.target.value) || 1 })} className="mt-1 h-9" />
              </label>
              <label className="text-[0.7rem] text-muted">Reps
                <Input aria-label={`${it.name} reps`} value={it.reps} maxLength={20} placeholder="8-10" onChange={(e) => set(i, { reps: e.target.value })} className="mt-1 h-9" />
              </label>
              <label className="text-[0.7rem] text-muted">Rest (sec)
                <Input aria-label={`${it.name} rest`} type="number" inputMode="numeric" min={0} max={900} value={it.restSeconds ?? ""} onChange={(e) => set(i, { restSeconds: e.target.value === "" ? null : Number(e.target.value) })} className="mt-1 h-9" />
              </label>
            </div>
            <Input aria-label={`${it.name} note`} value={it.notes ?? ""} maxLength={300} placeholder="Coaching note (optional), e.g. slow 3-second lowering" onChange={(e) => set(i, { notes: e.target.value || null })} className="mt-2 h-9" />
          </li>
        ))}
      </ol>
      <ExercisePicker exercises={exercises} onPick={add} />
    </div>
  );
}
