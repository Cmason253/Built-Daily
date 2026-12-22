"use client";

import { Dumbbell, Pencil, Plus, Trophy } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label, NativeSelect } from "@/components/ui/input";
import { formatDateKey, weekdayOf } from "@/lib/domain/dates";
import { describeItem, formatSet, fromTemplate, WEEK_ORDER, WEEKDAYS, type PlannedWorkout, type WorkoutPlan } from "@/lib/domain/workouts";
import type { ClientWorkoutsView } from "@/lib/dal/workouts";
import { assignWorkout, removeWorkoutPlan, saveWorkoutPlan } from "@/server/workout-actions";
import { ExerciseHowTo } from "./exercise-demo";
import { ItemsEditor } from "./items-editor";

type Days = Partial<Record<number, PlannedWorkout>>;

function PlanDialog({ clientId, plan, view, trigger }: { clientId: string; plan: WorkoutPlan | null; view: ClientWorkoutsView; trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [startsOn, setStartsOn] = useState("");
  const [endsOn, setEndsOn] = useState("");
  const [days, setDays] = useState<Days>({});
  const [editing, setEditing] = useState<number | null>(null);
  const { pending, run } = useAction();
  const reset = () => {
    setName(plan?.name ?? "Training plan"); setStartsOn(plan?.startsOn ?? view.today); setEndsOn(plan?.endsOn ?? "");
    setDays(structuredClone(plan?.days ?? {})); setEditing(null);
  };
  const choose = (day: number, templateId: string) => {
    const t = view.templates.find((x) => x.id === templateId);
    const next = { ...days };
    if (t) next[day] = fromTemplate(t); else delete next[day];
    setDays(next);
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) reset(); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogTitle>{plan ? "Edit workout plan" : "Create workout plan"}</DialogTitle>
        <DialogDescription>Pick a workout for each training day. Tap Customize to tweak this client&apos;s copy.</DialogDescription>
        {view.templates.length === 0 ? (
          <p className="mt-4 text-sm text-muted">You don&apos;t have any workouts yet. <Link href="/mentor/workouts" className="text-gold hover:underline">Build one in Workouts</Link> first.</p>
        ) : (
          <form className="mt-4 space-y-4" onSubmit={(e) => {
            e.preventDefault();
            const payload = Object.fromEntries(Object.entries(days).filter(([, v]) => v).map(([k, v]) => [k, v!]));
            run(() => saveWorkoutPlan({ clientId, plan: { name, startsOn, endsOn: endsOn || null, days: payload } }), { onSuccess: () => setOpen(false) });
          }}>
            <div className="space-y-1.5"><Label htmlFor="plan-name">Plan name</Label><Input id="plan-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} required /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="plan-start">Starts</Label><Input id="plan-start" type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} required /></div>
              <div className="space-y-1.5"><Label htmlFor="plan-end">Ends (optional)</Label><Input id="plan-end" type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} /></div>
            </div>
            <ul className="space-y-2">
              {WEEK_ORDER.map((d) => {
                const w = days[d];
                const label = WEEKDAYS[d];
                return (
                  <li key={d} className="rounded-xl border border-line p-3">
                    <div className="flex items-center gap-2">
                      <span className="w-10 shrink-0 text-xs font-medium text-gold">{label}</span>
                      <NativeSelect aria-label={`${label} workout`} className="min-w-0 flex-1" value={w?.templateId ?? (w ? "custom" : "")} onChange={(e) => choose(d, e.target.value)}>
                        <option value="">Rest / no workout</option>
                        {w && !w.templateId && <option value="custom">{w.name} (custom)</option>}
                        {view.templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                      </NativeSelect>
                      {w && <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(editing === d ? null : d)} aria-expanded={editing === d}>{editing === d ? "Done" : "Customize"}</Button>}
                    </div>
                    {w && editing === d && (
                      <div className="mt-3">
                        <ItemsEditor items={w.items} exercises={view.exercises} onChange={(items) => setDays({ ...days, [d]: { ...w, items } })} />
                      </div>
                    )}
                    {w && editing !== d && <p className="mt-1 pl-12 text-xs text-muted">{w.items.length} exercise{w.items.length === 1 ? "" : "s"}</p>}
                  </li>
                );
              })}
            </ul>
            <div className="flex justify-end"><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : "Save plan"}</Button></div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Quick assign: pick a workout and the days, today pre-selected. */
function AssignDialog({ clientId, view }: { clientId: string; view: ClientWorkoutsView }) {
  const todayWd = weekdayOf(view.today);
  const [open, setOpen] = useState(false);
  const [templateId, setTemplateId] = useState("");
  const [days, setDays] = useState<number[]>([todayWd]);
  const { pending, run } = useAction();
  const toggle = (d: number) => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));
  const replacing = days.filter((d) => view.plan?.days[d]).map((d) => `${WEEKDAYS[d]} (${view.plan!.days[d]!.name})`);
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) { setTemplateId(""); setDays([todayWd]); } }}>
      <DialogTrigger asChild><Button variant="primary" size="sm"><Dumbbell /> Assign workout</Button></DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogTitle>Assign a workout</DialogTitle>
        <DialogDescription>Pick a workout and the days it repeats. It shows on their Today list right away.</DialogDescription>
        {view.templates.length === 0 ? (
          <p className="mt-4 text-sm text-muted">No workouts built yet. <Link href="/mentor/workouts" className="text-gold underline">Build one in Workouts</Link> first.</p>
        ) : (
          <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); run(() => assignWorkout({ clientId, templateId, days }), { onSuccess: () => setOpen(false) }); }}>
            <div className="space-y-1.5">
              <Label htmlFor="assign-template">Workout</Label>
              <NativeSelect id="assign-template" value={templateId} onChange={(e) => setTemplateId(e.target.value)} required>
                <option value="">Choose a workout…</option>
                {view.templates.map((t) => <option key={t.id} value={t.id}>{t.name} · {t.items.length} exercise{t.items.length === 1 ? "" : "s"}</option>)}
              </NativeSelect>
            </div>
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium">Days</legend>
              <div className="grid grid-cols-7 gap-1.5">
                {WEEK_ORDER.map((d) => (
                  <button key={d} type="button" aria-pressed={days.includes(d)} aria-label={`${WEEKDAYS[d]}${d === todayWd ? " (today)" : ""}`} onClick={() => toggle(d)}
                    className={`rounded-lg border py-2 text-xs transition-colors ${days.includes(d) ? "border-gold bg-gold-soft text-gold" : "border-line text-muted hover:border-line-strong"}`}>
                    {WEEKDAYS[d]}{d === todayWd && <span className="block text-[0.6rem]">today</span>}
                  </button>
                ))}
              </div>
              {replacing.length > 0 && <p className="mt-2 text-xs text-subtle">Replaces {replacing.join(", ")}.</p>}
            </fieldset>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={pending || !templateId || days.length === 0}>Assign</Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Mentor view of a client's workout plan and recent lifts. */
export function WorkoutPlanCard({ clientId, view, gaps = [] }: { clientId: string; view: ClientWorkoutsView; gaps?: string[] }) {
  const { pending, run } = useAction();
  const plan = view.plan;
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <CardTitle>Workout plan</CardTitle>
        <div className="flex flex-wrap items-center gap-1">
          {plan && <Button variant="ghost" size="sm" disabled={pending} onClick={() => { if (confirm("Remove this client's workout plan? Their logged workouts stay.")) run(() => removeWorkoutPlan({ clientId })); }}>Remove</Button>}
          <AssignDialog clientId={clientId} view={view} />
          <PlanDialog clientId={clientId} plan={plan} view={view}
            trigger={<Button variant="outline" size="sm">{plan ? <><Pencil /> Edit plan</> : <><Plus /> Create plan</>}</Button>} />
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {!plan ? (
          <p className="flex items-center gap-2 text-sm text-muted"><Dumbbell className="size-4" /> No workout plan yet.</p>
        ) : (
          <div>
            <p className="text-sm font-medium">{plan.name}</p>
            {gaps.length > 0 && (
              <p className="mb-3 rounded-lg border border-gold/30 bg-gold-soft px-3 py-2 text-xs text-gold" data-testid="plan-gaps">
                Their routine has a workout on {gaps.join(", ")}, but this plan has nothing those days, so they&apos;ll see no exercises. Add a workout to those days or change the routine.
              </p>
            )}
            <p className="text-xs text-muted">From {formatDateKey(plan.startsOn, { month: "short", day: "numeric", year: "numeric" })}{plan.endsOn ? ` to ${formatDateKey(plan.endsOn, { month: "short", day: "numeric", year: "numeric" })}` : ""}</p>
            <ul className="mt-3 space-y-2">
              {WEEK_ORDER.filter((d) => plan.days[d]).map((d) => {
                const w = plan.days[d]!;
                return (
                  <li key={d} className="rounded-xl border border-line bg-surface p-3" data-testid="plan-day">
                    <p className="text-sm"><span className="mr-2 text-xs font-medium text-gold">{WEEKDAYS[d]}</span>{w.name}</p>
                    <ul className="mt-1.5 space-y-0.5">
                      {w.items.map((i, n) => <li key={n} className="flex items-center justify-between gap-3 text-xs"><span className="flex min-w-0 items-center gap-2"><ExerciseHowTo name={i.name} instructions={view.info[i.exerciseId]?.instructions} videoUrl={view.info[i.exerciseId]?.videoUrl} size="sm" /><span className="min-w-0 truncate text-muted">{i.name}</span></span><span className="shrink-0 text-subtle tabular">{describeItem(i)}</span></li>)}
                    </ul>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        <div>
          <p className="eyebrow mb-2">Recent lifts</p>
          {view.recent.filter((w) => w.sets.length).length === 0 ? <p className="text-sm text-muted">No workouts logged with sets yet.</p> : (
            <ul className="space-y-3">
              {view.recent.filter((w) => w.sets.length).slice(0, 5).map((w) => {
                const ids = [...new Set(w.sets.map((s) => s.exerciseId))];
                return (
                  <li key={w.id} className="text-sm">
                    <p className="font-medium">{w.title} <span className="text-xs font-normal text-muted">· {formatDateKey(w.performedOn, { weekday: "short", month: "short", day: "numeric" })}{w.perceivedEffort ? ` · effort ${w.perceivedEffort}/10` : ""}</span></p>
                    <ul className="mt-1 space-y-0.5 text-xs">
                      {ids.map((id) => {
                        const sets = w.sets.filter((s) => s.exerciseId === id);
                        return (
                          <li key={id} className="flex flex-wrap gap-x-2 text-muted">
                            <span className="text-fg/90">{view.names[id] ?? "Exercise"}:</span>
                            {sets.map((s) => <span key={s.setNumber} className={s.isPersonalRecord ? "inline-flex items-center gap-1 text-gold" : ""}>{s.isPersonalRecord && <Trophy className="size-3" aria-label="Personal record" />}{formatSet(s)}</span>)}
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
