"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import type { Exercise, WorkoutItem } from "@/lib/domain/workouts";

/** Edit a workout's exercise list: pick from the library, set sets × reps, rest and a note; reorder. */
export function ItemsEditor({ items, exercises, onChange }: { items: WorkoutItem[]; exercises: Exercise[]; onChange: (items: WorkoutItem[]) => void }) {
  const [pick, setPick] = useState("");
  const set = (i: number, patch: Partial<WorkoutItem>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: -1 | 1) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  const add = () => {
    const e = exercises.find((x) => x.id === pick);
    if (!e) return;
    onChange([...items, { exerciseId: e.id, name: e.name, sets: 3, reps: "10", restSeconds: 90, notes: null }]);
    setPick("");
  };
  return (
    <div className="space-y-3">
      {items.length === 0 && <p className="text-xs text-muted">No exercises yet. Add one below.</p>}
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
      <div className="flex gap-2">
        <NativeSelect aria-label="Add exercise" value={pick} onChange={(e) => setPick(e.target.value)} className="min-w-0 flex-1">
          <option value="">Choose an exercise…</option>
          {exercises.map((e) => <option key={e.id} value={e.id}>{e.name}{e.equipment ? ` (${e.equipment})` : ""}</option>)}
        </NativeSelect>
        <Button type="button" variant="outline" onClick={add} disabled={!pick}><Plus /> Add</Button>
      </div>
    </div>
  );
}
