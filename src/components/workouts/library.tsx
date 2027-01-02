"use client";

import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";
import { searchExercises } from "@/lib/domain/exercise-search";
import { describeItem, EXERCISE_CATEGORIES, type Exercise, type ExerciseCategory, type WorkoutItem, type WorkoutTemplate } from "@/lib/domain/workouts";
import { addExercise, deleteWorkoutTemplate, saveWorkoutTemplate } from "@/server/workout-actions";
import { ExerciseHowTo } from "./exercise-demo";
import { ItemsEditor } from "./items-editor";

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Create or edit a workout template. */
export function TemplateDialog({ template, exercises, trigger }: { template?: WorkoutTemplate; exercises: Exercise[]; trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(template?.name ?? "");
  const [description, setDescription] = useState(template?.description ?? "");
  const [items, setItems] = useState<WorkoutItem[]>(template?.items ?? []);
  const { pending, run } = useAction();
  const reset = () => { setName(template?.name ?? ""); setDescription(template?.description ?? ""); setItems(template?.items ?? []); };
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) reset(); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogTitle>{template ? "Edit workout" : "New workout"}</DialogTitle>
        <DialogDescription>Reusable across clients. Assigning it to a client copies it, so you can tweak their version.</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={(e) => {
          e.preventDefault();
          run(() => saveWorkoutTemplate({ id: template?.id ?? null, name, description, items }), { onSuccess: () => setOpen(false) });
        }}>
          <div className="space-y-1.5"><Label htmlFor="tpl-name">Name</Label><Input id="tpl-name" value={name} maxLength={120} placeholder="Upper Body A" onChange={(e) => setName(e.target.value)} required /></div>
          <div className="space-y-1.5"><Label htmlFor="tpl-desc">Description (optional)</Label><Textarea id="tpl-desc" value={description} maxLength={1000} className="min-h-[60px]" onChange={(e) => setDescription(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Exercises</Label><ItemsEditor items={items} exercises={exercises} onChange={setItems} /></div>
          <div className="flex justify-end gap-2"><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : "Save workout"}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AddExerciseDialog() {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", category: "strength" as ExerciseCategory, equipment: "", instructions: "", videoUrl: "" });
  const { pending, run } = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline" size="sm"><Plus /> Add exercise</Button></DialogTrigger>
      <DialogContent>
        <DialogTitle>Add exercise</DialogTitle>
        <DialogDescription>Adds it to the shared library for every workout.</DialogDescription>
        <form className="mt-4 space-y-3" onSubmit={(e) => {
          e.preventDefault();
          run(() => addExercise(f), { onSuccess: () => { setOpen(false); setF({ name: "", category: "strength", equipment: "", instructions: "", videoUrl: "" }); } });
        }}>
          <div className="space-y-1.5"><Label htmlFor="ex-name">Name</Label><Input id="ex-name" value={f.name} maxLength={120} onChange={(e) => setF({ ...f, name: e.target.value })} required /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="ex-cat">Type</Label>
              <NativeSelect id="ex-cat" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as ExerciseCategory })}>
                {EXERCISE_CATEGORIES.map((c) => <option key={c} value={c}>{cap(c)}</option>)}
              </NativeSelect>
            </div>
            <div className="space-y-1.5"><Label htmlFor="ex-eq">Equipment</Label><Input id="ex-eq" value={f.equipment} maxLength={80} placeholder="Dumbbells" onChange={(e) => setF({ ...f, equipment: e.target.value })} /></div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="ex-how">How to do it (optional)</Label><Textarea id="ex-how" value={f.instructions} maxLength={4000} onChange={(e) => setF({ ...f, instructions: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="ex-vid">Demo video link (optional)</Label><Input id="ex-vid" type="url" value={f.videoUrl} placeholder="https://" onChange={(e) => setF({ ...f, videoUrl: e.target.value })} /></div>
          <div className="flex justify-end"><Button type="submit" variant="primary" disabled={pending}>{pending ? "Adding…" : "Add exercise"}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function WorkoutLibrary({ exercises, templates }: { exercises: Exercise[]; templates: WorkoutTemplate[] }) {
  const { pending, run } = useAction();
  const [filter, setFilter] = useState<ExerciseCategory | "all">("all");
  const [q, setQ] = useState("");
  const shown = searchExercises(exercises.filter((e) => filter === "all" || e.category === filter), q);
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <section aria-labelledby="tpl-title" className="min-w-0 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="tpl-title" className="display">Workouts</h2>
          <TemplateDialog exercises={exercises} trigger={<Button variant="primary" size="sm"><Plus /> New workout</Button>} />
        </div>
        {templates.length === 0 ? <p className="rounded-2xl border border-line bg-card p-5 text-sm text-muted">No workouts yet. Create one, then assign it from a client&apos;s page.</p> : (
          <ul className="space-y-3">
            {templates.map((t) => (
              <li key={t.id} className="rounded-2xl border border-line bg-card p-5" data-testid="workout-template">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold">{t.name}</h3>
                    {t.description && <p className="mt-0.5 text-xs text-muted">{t.description}</p>}
                  </div>
                  <div className="flex shrink-0 items-center">
                    <TemplateDialog template={t} exercises={exercises} trigger={<Button variant="ghost" size="icon" aria-label={`Edit ${t.name}`}><Pencil /></Button>} />
                    <Button variant="ghost" size="icon" aria-label={`Delete ${t.name}`} disabled={pending}
                      onClick={() => { if (confirm(`Delete "${t.name}"? Clients who already have it keep their copy.`)) run(() => deleteWorkoutTemplate({ id: t.id })); }}><Trash2 /></Button>
                  </div>
                </div>
                <ol className="mt-3 space-y-1 text-sm">
                  {t.items.map((i, n) => (
                    <li key={n} className="flex justify-between gap-3"><span className="min-w-0 truncate">{i.name}</span><span className="shrink-0 text-xs text-muted tabular">{describeItem(i)}</span></li>
                  ))}
                </ol>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="lib-title" className="min-w-0 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="lib-title" className="display">Exercise library</h2>
          <AddExerciseDialog />
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
          <Input type="search" aria-label="Search the library" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: chest, legs, abs, dumbbells, bands, door…" className="h-10 pl-9" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(["all", ...EXERCISE_CATEGORIES] as const).map((c) => (
            <button key={c} type="button" onClick={() => setFilter(c)} aria-pressed={filter === c}
              className={`rounded-full border px-3 py-1 text-xs ${filter === c ? "border-gold/40 bg-gold-soft text-gold" : "border-line text-muted hover:text-fg"}`}>{c === "all" ? "All" : cap(c)}</button>
          ))}
        </div>
        {shown.length === 0 && <p className="rounded-2xl border border-line bg-card p-4 text-sm text-muted">No exercises match. Try a muscle (chest, back, legs, abs) or equipment (dumbbells, bands).</p>}
        <ul className="divide-y divide-line rounded-2xl border border-line bg-card px-4" data-testid="exercise-library">
          {shown.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <span className="flex min-w-0 items-center gap-3"><ExerciseHowTo name={e.name} instructions={e.instructions} videoUrl={e.videoUrl} size="sm" /><span className="min-w-0 truncate">{e.name}</span></span>
              <span className="flex shrink-0 items-center gap-2">{e.equipment && <span className="text-xs text-subtle">{e.equipment}</span>}<Badge>{cap(e.category)}</Badge></span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
