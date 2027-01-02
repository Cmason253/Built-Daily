"use client";

import { CalendarRange, ChevronDown, ChevronLeft, ChevronRight, Clock, Dumbbell, Footprints, ListChecks, ListPlus, ListTodo, MoreHorizontal, Pencil, Plus, Utensils } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CommitmentDialog } from "@/components/mentor/commitments";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input, Label } from "@/components/ui/input";
import type { ClientDay, DayRow, DayStatus } from "@/lib/domain/client-day";
import { formatDateKey, type DateKey } from "@/lib/domain/dates";
import { formatHhmm } from "@/lib/domain/routine";
import { PILLAR_LABELS } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { setCommitmentException } from "@/server/commitment-actions";
import { setClientMealTime } from "@/server/nutrition-actions";
import { makeTodoCommitment } from "@/server/todo-actions";
import { AssignDialog, CardioDialog } from "@/components/workouts/plan-card";
import { ExerciseHowTo } from "@/components/workouts/exercise-demo";
import type { ClientWorkoutsView } from "@/lib/dal/workouts";
import { describeItem, type PlannedWorkout } from "@/lib/domain/workouts";

const STATUS: Record<DayStatus, { label: string; tag: string; dot: string; card: string }> = {
  done: { label: "Done", tag: "text-gold", dot: "bg-gold border-gold", card: "border-line bg-surface" },
  missed: { label: "Missed", tag: "text-warning", dot: "border-warning bg-bg", card: "border-warning/40 bg-warning/5" },
  late: { label: "Not done yet", tag: "text-warning", dot: "border-warning/70 bg-bg", card: "border-line bg-surface" },
  next: { label: "Up next", tag: "font-semibold text-gold", dot: "border-gold bg-bg ring-2 ring-gold/30", card: "border-gold/70 bg-card shadow-[0_0_0_1px_rgba(197,167,109,0.35)]" },
  later: { label: "Later", tag: "text-subtle", dot: "border-line-strong bg-bg", card: "border-line bg-transparent" },
  excused: { label: "Excused", tag: "text-subtle", dot: "border-line-strong bg-line", card: "border-dashed border-line bg-transparent" },
  rest: { label: "Rest day", tag: "text-subtle", dot: "border-line-strong bg-line", card: "border-dashed border-line bg-transparent" },
  planned: { label: "", tag: "text-subtle", dot: "border-line-strong bg-bg", card: "border-line bg-transparent" },
};

/**
 * The client's day for their mentor, as one timeline (routine, meals, workouts) in the client's time
 * zone. Step through the last week and the week ahead; edit a commitment, excuse a day, move a meal
 * or add a commitment from here.
 */
export function ClientDayCard({ clientId, firstName, day, today, minDay, maxDay, faithEnabled, hasNutrition, workouts }: {
  clientId: string; firstName: string; day: ClientDay; today: DateKey; minDay: DateKey; maxDay: DateKey; faithEnabled: boolean; hasNutrition: boolean; workouts: ClientWorkoutsView;
}) {
  const base = `/mentor/clients/${clientId}`;
  const step = (n: number) => {
    const d = new Date(`${day.date}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    const key = d.toISOString().slice(0, 10);
    return key === today ? base : `${base}?day=${key}`;
  };
  const label = day.when === "today" ? "Today" : formatDateKey(day.date, { weekday: "long" });
  const canEditStatus = day.when !== "future";
  return (
    <Card id="day" data-testid="client-day">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Button asChild={day.date > minDay} size="icon" variant="ghost" aria-label="Previous day" disabled={day.date <= minDay}>
            {day.date > minDay ? <Link href={`${step(-1)}#day`} scroll={false}><ChevronLeft /></Link> : <ChevronLeft />}
          </Button>
          <div className="min-w-0 text-center sm:text-left">
            <CardTitle>{firstName}&apos;s {label}</CardTitle>
            <p className="text-xs text-muted">{formatDateKey(day.date, { weekday: "short", month: "short", day: "numeric" })} · their time zone</p>
          </div>
          <Button asChild={day.date < maxDay} size="icon" variant="ghost" aria-label="Next day" disabled={day.date >= maxDay}>
            {day.date < maxDay ? <Link href={`${step(1)}#day`} scroll={false}><ChevronRight /></Link> : <ChevronRight />}
          </Button>
          {day.when !== "today" && <Link href={`${base}#day`} scroll={false} className="ml-1 text-xs text-gold hover:underline">Back to today</Link>}
        </div>
        <div className="flex flex-wrap gap-2">
          <CommitmentDialog clientId={clientId} today={today} faithEnabled={faithEnabled}>
            <Button size="sm" variant="primary"><Plus /> Add</Button>
          </CommitmentDialog>
          <Button asChild size="sm" variant="secondary"><Link href={`${base}/routine`}><CalendarRange /> Routine builder</Link></Button>
          <Button asChild size="sm" variant="secondary"><Link href={`${base}/commitments`}><ListChecks /> Manage</Link></Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-2" data-testid="day-counts">
          <Stat label="Done" value={<>{day.counts.done}<span className="text-sm text-muted"> / {day.counts.total}</span></>} />
          <Stat label="Missed" value={<span className={day.counts.missed ? "text-warning" : undefined}>{day.counts.missed}</span>} />
          <Stat label={day.when === "today" ? "Next" : day.when === "future" ? "Planned" : "Meals"} value={
            <span className="truncate text-base text-gold">{day.when === "today" ? day.nextLabel ?? "All clear" : day.when === "future" ? `${day.rows.length} items` : day.mealsKnown ? `${day.rows.filter((r) => r.kind === "meal" && r.status === "done").length} / ${day.rows.filter((r) => r.kind === "meal").length}` : "—"}</span>
          } />
        </div>
        {day.rows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">Nothing scheduled this day.</p>
        ) : (
          <ol className="flex flex-col" aria-label={`${firstName}'s ${label}`}>
            {day.rows.map((r) => <Row key={r.key} row={r} clientId={clientId} today={today} faithEnabled={faithEnabled} canEditStatus={canEditStatus} date={day.date} hasNutrition={hasNutrition} workouts={workouts} />)}
          </ol>
        )}
        {hasNutrition && <p className="text-xs text-subtle">Meals are optional check-offs and don&apos;t count toward Daily Execution.{!day.mealsKnown && day.when === "past" ? " Meal check-offs are kept for the last 7 days." : ""}</p>}
      </CardContent>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-line bg-surface px-3 py-2">
      <p className="text-[0.7rem] text-muted">{label}</p>
      <p className="tabular mt-0.5 truncate text-xl font-semibold">{value}</p>
    </div>
  );
}

function Row({ row, clientId, today, faithEnabled, canEditStatus, date, hasNutrition, workouts }: {
  row: DayRow; clientId: string; today: DateKey; faithEnabled: boolean; canEditStatus: boolean; date: DateKey; hasNutrition: boolean; workouts: ClientWorkoutsView;
}) {
  const st = STATUS[row.status];
  // Workout rows: the routine's workout commitment, or a plan workout on a day the routine has none.
  const isWorkout = row.kind === "workout" || (row.kind === "habit" && row.habit.isWorkout);
  const planned = row.kind === "meal" || row.kind === "todo" ? null : row.workout;
  const [open, setOpen] = useState(false);
  const title = row.kind === "meal" ? row.meal.name : row.kind === "workout" ? row.workout.name : row.kind === "todo" ? row.todo.title : row.habit.title;
  const detail = row.kind === "todo" ? "Their own to-do · not counted" : row.kind === "meal"
    ? `Meal · ${row.meal.meal.macro.kcal} kcal · P ${row.meal.meal.macro.protein}g${row.meal.moved ? " · client moved it" : ""}`
    : row.kind === "workout"
      ? `Workout plan · ${row.workout.items.length} exercise${row.workout.items.length === 1 ? "" : "s"} · not in their routine`
      : [PILLAR_LABELS[row.habit.pillar], row.habit.isWorkout ? (planned ? `${planned.name} · ${planned.items.length} exercise${planned.items.length === 1 ? "" : "s"}` : null) : null, row.value].filter(Boolean).join(" · ");
  return (
    <li data-testid="day-row" data-status={row.status} className="grid grid-cols-[3.9rem_1rem_minmax(0,1fr)] gap-x-2.5">
      <span className={cn("tabular pt-3.5 text-right text-xs", row.status === "next" ? "text-gold" : "text-muted")}>{row.time ? formatHhmm(row.time) : "Any"}</span>
      <span className="flex flex-col items-center" aria-hidden="true">
        <span className="h-4 w-px bg-line" />
        <span className={cn("size-3 shrink-0 rounded-full border-2", st.dot)} />
        <span className="w-px flex-1 bg-line" />
      </span>
      <div className={cn("my-1 rounded-xl border px-3 py-2", st.card)}>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="flex min-w-0 items-start gap-1.5 text-sm font-medium leading-snug">
              {row.kind === "todo" && <ListTodo className="mt-0.5 size-3.5 shrink-0 text-subtle" aria-hidden="true" />}
              {row.kind === "meal" && <Utensils className="mt-0.5 size-3.5 shrink-0 text-gold/80" aria-hidden="true" />}
              {isWorkout && <Dumbbell className="mt-0.5 size-3.5 shrink-0 text-gold/80" aria-hidden="true" />}
              <span className="line-clamp-2">{title}</span>
            </p>
            <div className="mt-0.5 flex items-baseline justify-between gap-2 text-xs">
              <span className="min-w-0 truncate text-muted">{detail}</span>
              {st.label && <span className={cn("shrink-0 text-[0.7rem]", st.tag)}>{st.label}</span>}
            </div>
          </div>
          {row.kind === "habit" ? (
            <HabitActions row={row} clientId={clientId} today={today} faithEnabled={faithEnabled} canEditStatus={canEditStatus} date={date} />
          ) : row.kind === "meal" ? (
            <MealTime clientId={clientId} index={row.meal.index} name={row.meal.name} time={row.meal.time} custom={row.meal.custom || row.meal.moved} hasNutrition={hasNutrition} />
          ) : row.kind === "todo" && date >= today ? (
            <MakeCommitment clientId={clientId} todoId={row.todo.id} title={row.todo.title} />
          ) : null}
        </div>
        {isWorkout && (
          planned ? (
            <div className="mt-2 border-t border-line pt-2">
              <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between rounded-md py-1 text-xs text-gold hover:underline">
                {open ? "Hide exercises" : `Show ${planned.items.length} exercise${planned.items.length === 1 ? "" : "s"}`}
                <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} aria-hidden="true" />
              </button>
              {open && <WorkoutItems workout={planned} workouts={workouts} />}
              <WorkoutButtons clientId={clientId} workouts={workouts} date={date} has />
            </div>
          ) : (
            <div className="mt-2 rounded-lg border border-gold/30 bg-gold-soft px-2.5 py-2 text-xs text-gold" data-testid="day-no-workout">
              No workout assigned for this day, so they&apos;ll see no exercises.
              <WorkoutButtons clientId={clientId} workouts={workouts} date={date} has={false} />
            </div>
          )
        )}
      </div>
    </li>
  );
}

/** Turn the client's own to-do into a real commitment they're accountable for. */
function MakeCommitment({ clientId, todoId, title }: { clientId: string; todoId: string; title: string }) {
  const { pending, run } = useAction();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" aria-label={`Make ${title} a commitment`} disabled={pending}><ListPlus /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Make it a commitment in…</DropdownMenuLabel>
        {(["mind", "body", "purpose"] as const).map((p) => (
          <DropdownMenuItem key={p} onSelect={() => run(() => makeTodoCommitment({ clientId, todoId, pillar: p }))}>{PILLAR_LABELS[p]}</DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function WorkoutItems({ workout, workouts }: { workout: PlannedWorkout; workouts: ClientWorkoutsView }) {
  return (
    <ul className="mt-1 space-y-1.5" data-testid="day-workout-items">
      {workout.items.map((i, n) => (
        <li key={n} className="flex items-center justify-between gap-3 text-xs">
          <span className="flex min-w-0 items-center gap-2">
            <ExerciseHowTo name={i.name} instructions={workouts.info[i.exerciseId]?.instructions} videoUrl={workouts.info[i.exerciseId]?.videoUrl} size="sm" />
            <span className="min-w-0 truncate text-muted">{i.name}</span>
          </span>
          <span className="shrink-0 text-subtle tabular">{describeItem(i)}</span>
        </li>
      ))}
    </ul>
  );
}

function WorkoutButtons({ clientId, workouts, date, has }: { clientId: string; workouts: ClientWorkoutsView; date: DateKey; has: boolean }) {
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      <AssignDialog clientId={clientId} view={workouts} date={date}
        trigger={<Button size="sm" variant={has ? "secondary" : "primary"}><Dumbbell /> {has ? "Change workout" : "Assign workout"}</Button>} />
      <CardioDialog clientId={clientId} view={workouts} date={date} trigger={<Button size="sm" variant="ghost"><Footprints /> Add cardio</Button>} />
      {has && <Button asChild size="sm" variant="ghost"><Link href={`/mentor/clients/${clientId}#workouts`}>Edit exercises</Link></Button>}
    </div>
  );
}

function HabitActions({ row, clientId, today, faithEnabled, canEditStatus, date }: {
  row: Extract<DayRow, { kind: "habit" }>; clientId: string; today: DateKey; faithEnabled: boolean; canEditStatus: boolean; date: DateKey;
}) {
  const { pending, run } = useAction();
  const { habit, status } = row;
  const adjustable = canEditStatus && status !== "done" && status !== "rest";
  const set = (s: "excused" | "rescheduled" | "clear") => run(() => setCommitmentException({ clientId, habitId: habit.id, date, status: s }));
  return (
    <div className="flex shrink-0 items-center">
      <CommitmentDialog clientId={clientId} today={today} habit={habit} faithEnabled={faithEnabled}>
        <Button size="icon" variant="ghost" aria-label={`Edit ${habit.title}`}><Pencil /></Button>
      </CommitmentDialog>
      {adjustable && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" aria-label={`Adjust ${habit.title} for this day`} disabled={pending}><MoreHorizontal /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>{formatDateKey(date, { weekday: "long", month: "short", day: "numeric" })}</DropdownMenuLabel>
            {status !== "excused" && <DropdownMenuItem onSelect={() => set("excused")}>Excuse (not counted)</DropdownMenuItem>}
            {status !== "excused" && <DropdownMenuItem onSelect={() => set("rescheduled")}>Mark rescheduled</DropdownMenuItem>}
            {status === "excused" && <DropdownMenuItem onSelect={() => set("clear")}>Clear</DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

function MealTime({ clientId, index, name, time, custom, hasNutrition }: { clientId: string; index: number; name: string; time: string; custom: boolean; hasNutrition: boolean }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(time);
  const { pending, run } = useAction();
  const save = (t: string | null) => run(() => setClientMealTime({ clientId, mealIndex: index, time: t }), { onSuccess: () => setOpen(false) });
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setValue(time); }}>
      <DialogTrigger asChild><Button size="icon" variant="ghost" aria-label={`Change time for ${name}`}><Clock /></Button></DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogTitle>{name} time</DialogTitle>
        <DialogDescription>Moves it on the client&apos;s timeline every day. Change foods and portions on the nutrition page.</DialogDescription>
        <div className="space-y-1.5">
          <Label htmlFor={`meal-time-${index}`}>Time</Label>
          <Input id={`meal-time-${index}`} type="time" value={value} onChange={(e) => setValue(e.target.value)} />
        </div>
        <div className="flex flex-wrap justify-between gap-2">
          <div className="flex gap-2">
            {custom && <Button variant="ghost" size="sm" disabled={pending} onClick={() => save(null)}>Default time</Button>}
            {hasNutrition && <Button asChild variant="ghost" size="sm"><Link href={`/mentor/clients/${clientId}/nutrition`}>Edit foods</Link></Button>}
          </div>
          <Button variant="primary" size="sm" disabled={pending || !/^\d{2}:\d{2}$/.test(value)} onClick={() => save(value)}>Save</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
