"use client";
import { Bell, Check, Moon, MoreHorizontal, Pencil, Plus, RotateCcw, Square } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";
import { describeSchedule } from "@/lib/domain/accountability";
import { blockFor, DAY_BLOCK_LABELS, DAY_BLOCKS, formatHhmm } from "@/lib/domain/routine";
import { formatDateKey, type DateKey } from "@/lib/domain/dates";
import { PILLAR_LABELS, type CompletionStatus, type Habit, type Pillar } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { endCommitment, restartCommitment, saveCommitment, setCommitmentException, setRestDay } from "@/server/commitment-actions";

const WEEK = [
  { d: 1, l: "M" }, { d: 2, l: "T" }, { d: 3, l: "W" }, { d: 4, l: "T" }, { d: 5, l: "F" }, { d: 6, l: "S" }, { d: 0, l: "S" },
];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const TYPE_LABELS: Record<string, string> = { checkbox: "Checkbox", number: "Number", duration: "Duration (minutes)", text: "Written response" };

export function CommitmentDialog({ clientId, today, habit, faithEnabled, children }: {
  clientId: string; today: DateKey; habit?: Habit; faithEnabled: boolean; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useAction();
  const [pillar, setPillar] = useState<Pillar>(habit?.pillar ?? "mind");
  const [type, setType] = useState<string>(habit?.completionType ?? "checkbox");
  const [frequency, setFrequency] = useState<"days" | "once">(habit?.oneTimeDate ? "once" : "days");
  const [days, setDays] = useState<number[]>(habit?.daysOfWeek.length ? habit.daysOfWeek : [1, 2, 3, 4, 5]);
  const started = !!habit && habit.startDate < today;
  const [time, setTime] = useState(habit?.scheduledTime ?? "");

  function submit(form: FormData) {
    const num = (k: string) => { const v = String(form.get(k) ?? "").trim(); return v ? Number(v) : null; };
    const str = (k: string) => String(form.get(k) ?? "");
    run(
      () => saveCommitment({
        clientId,
        habitId: habit?.id ?? null,
        title: str("title"),
        description: str("description"),
        pillar,
        completionType: type as "checkbox",
        targetValue: num("targetValue"),
        targetUnit: str("targetUnit"),
        isWorkout: form.get("isWorkout") === "on",
        frequency,
        daysOfWeek: days,
        oneTimeDate: frequency === "once" ? str("oneTimeDate") || null : null,
        startDate: habit?.startDate ?? (str("startDate") || today),
        endDate: str("endDate") || null,
        scheduledTime: time || null,
        dayBlock: (str("dayBlock") || null) as "morning" | null,
        reminder: !!time && form.get("reminder") === "on",
        clientCanAdjust: form.get("clientCanAdjust") === "on",
      }),
      { onSuccess: () => setOpen(false) },
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent side="right" className="overflow-y-auto">
        <DialogTitle>{habit ? "Edit commitment" : "New commitment"}</DialogTitle>
        <DialogDescription>
          {started ? "Schedule changes apply from today. Past days keep the schedule that was in place." : "Only scheduled days count toward the client's completion."}
        </DialogDescription>
        <form action={submit} className="mt-5 space-y-4">
          <div className="space-y-1.5"><Label htmlFor="c-title">Title</Label><Input id="c-title" name="title" required minLength={2} maxLength={120} defaultValue={habit?.title} placeholder="e.g. Ten minutes of reading" /></div>
          <div className="space-y-1.5"><Label htmlFor="c-desc">Description <span className="text-subtle">(optional)</span></Label><Textarea id="c-desc" name="description" rows={2} maxLength={500} defaultValue={habit?.description ?? ""} /></div>

          <fieldset className="space-y-3 rounded-lg border border-line p-3">
            <legend className="px-1 text-sm font-medium">When in the day</legend>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="c-time">Time <span className="text-subtle">(optional)</span></Label><Input id="c-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="c-block">Section</Label>
                <NativeSelect id="c-block" name="dayBlock" defaultValue={habit?.dayBlock ?? ""}>
                  <option value="">Based on the time</option>
                  {DAY_BLOCKS.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
                </NativeSelect>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="reminder" defaultChecked={!!habit?.reminderTime} disabled={!time} className="size-4 accent-[#c5a76d]" /> Send a reminder at this time</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="clientCanAdjust" defaultChecked={habit?.clientCanAdjust} className="size-4 accent-[#c5a76d]" /> Client can adjust the time</label>
            <p className="text-xs text-muted">No time = &ldquo;Anytime today&rdquo;. Need a different time on weekends? Add a second commitment for those days.</p>
          </fieldset>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="c-pillar">Pillar</Label>
              <NativeSelect id="c-pillar" value={pillar} onChange={(e) => setPillar(e.target.value as Pillar)}>
                <option value="mind">Mind</option><option value="body">Body</option><option value="purpose">Purpose</option>
                {(faithEnabled || pillar === "faith") && <option value="faith">Faith (client opted in)</option>}
              </NativeSelect>
            </div>
            <div className="space-y-1.5"><Label htmlFor="c-type">How it&apos;s logged</Label>
              <NativeSelect id="c-type" value={type} onChange={(e) => setType(e.target.value)}>
                {Object.entries(TYPE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </NativeSelect>
            </div>
          </div>

          {(type === "number" || type === "duration") && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="c-target">Target <span className="text-subtle">(optional)</span></Label><Input id="c-target" name="targetValue" type="number" min={0} step="any" defaultValue={habit?.targetValue ?? ""} /></div>
              {type === "number"
                ? <div className="space-y-1.5"><Label htmlFor="c-unit">Unit</Label><Input id="c-unit" name="targetUnit" maxLength={20} defaultValue={habit?.targetUnit ?? ""} placeholder="oz, pages, steps" /></div>
                : <div className="space-y-1.5"><Label>Unit</Label><p className="flex h-10 items-center text-sm text-muted">minutes</p></div>}
            </div>
          )}
          {pillar === "body" && (
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isWorkout" defaultChecked={habit?.isWorkout} className="size-4 accent-[#c5a76d]" /> Scheduled workout <span className="text-xs text-muted">(skipped on rest days)</span></label>
          )}

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Schedule</legend>
            <div className="flex gap-1 rounded-lg border border-line bg-surface p-1 text-sm" role="radiogroup">
              {(["days", "once"] as const).map((f) => (
                <button key={f} type="button" role="radio" aria-checked={frequency === f} onClick={() => setFrequency(f)}
                  className={cn("flex-1 rounded-md px-3 py-1.5 cursor-pointer", frequency === f ? "bg-elevated text-fg" : "text-muted hover:text-fg")}>
                  {f === "days" ? "Recurring" : "One time"}
                </button>
              ))}
            </div>
            {frequency === "days" ? (
              <div>
                <div className="flex gap-1.5" role="group" aria-label="Days of the week">
                  {WEEK.map(({ d, l }) => {
                    const on = days.includes(d);
                    return (
                      <button key={d} type="button" aria-pressed={on} aria-label={DAY_NAMES[d]} onClick={() => setDays(on ? days.filter((x) => x !== d) : [...days, d])}
                        className={cn("size-9 rounded-full border text-xs font-medium cursor-pointer", on ? "border-gold bg-gold text-black" : "border-line text-muted hover:border-line-strong")}>{l}</button>
                    );
                  })}
                </div>
                <div className="mt-2 flex gap-3 text-xs text-muted">
                  <button type="button" className="hover:text-fg cursor-pointer" onClick={() => setDays([0, 1, 2, 3, 4, 5, 6])}>Daily</button>
                  <button type="button" className="hover:text-fg cursor-pointer" onClick={() => setDays([1, 2, 3, 4, 5])}>Weekdays</button>
                  <button type="button" className="hover:text-fg cursor-pointer" onClick={() => setDays([1, 3, 5])}>Mon · Wed · Fri</button>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5"><Label htmlFor="c-once">Date</Label><Input id="c-once" name="oneTimeDate" type="date" required min={today} defaultValue={habit?.oneTimeDate ?? today} /></div>
            )}
          </fieldset>

          <div className="grid grid-cols-2 gap-3">
            {!habit && <div className="space-y-1.5"><Label htmlFor="c-start">Starts</Label><Input id="c-start" name="startDate" type="date" defaultValue={today} /></div>}
            <div className="space-y-1.5"><Label htmlFor="c-end">Ends <span className="text-subtle">(optional)</span></Label><Input id="c-end" name="endDate" type="date" min={habit?.startDate ?? today} defaultValue={habit?.endDate ?? ""} /></div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : habit ? "Save changes" : "Add commitment"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export type DayCell = { date: DateKey; scheduled: boolean; status: CompletionStatus | "open" | "rest" | null; value: string | null };

const CELL: Record<string, { cls: string; label: string }> = {
  completed: { cls: "bg-success/80 border-success/80", label: "Done" },
  missed: { cls: "border-warning/70 bg-warning/15", label: "Not logged" },
  excused: { cls: "border-line bg-[repeating-linear-gradient(135deg,#2c2c2c_0_3px,transparent_3px_6px)]", label: "Excused" },
  rescheduled: { cls: "border-line bg-[repeating-linear-gradient(135deg,#2c2c2c_0_3px,transparent_3px_6px)]", label: "Rescheduled" },
  rest: { cls: "border-line bg-surface", label: "Rest day" },
  open: { cls: "border-line-strong bg-transparent", label: "Open today" },
};

export function CommitmentRow({ clientId, habit, cells, today, faithEnabled }: { clientId: string; habit: Habit; cells: DayCell[]; today: DateKey; faithEnabled: boolean }) {
  const { pending, run } = useAction();
  const target = habit.targetValue ? `${habit.targetValue} ${habit.targetUnit ?? ""}`.trim() : null;
  return (
    <li className="flex flex-col gap-3 py-3 md:flex-row md:items-center">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{habit.title}{habit.isWorkout && <Badge tone="neutral" className="ml-2 align-middle">Workout</Badge>}</p>
        <p className="mt-0.5 text-xs text-muted">
          {habit.scheduledTime ? <span className="tabular text-fg/80">{formatHhmm(habit.scheduledTime)} · </span> : null}
          {blockFor(habit) ? `${DAY_BLOCK_LABELS[blockFor(habit)!]} · ` : "Anytime · "}
          {habit.reminderTime && <Bell className="mr-1 inline size-3 align-[-1px] text-gold" aria-label="Reminder on" />}
          {habit.clientCanAdjust && <span className="text-gold/80">client can adjust · </span>}
          {describeSchedule(habit.daysOfWeek, habit.oneTimeDate)} · {TYPE_LABELS[habit.completionType] ?? habit.completionType}{target ? ` · target ${target}` : ""}
          {habit.endDate ? ` · ends ${formatDateKey(habit.endDate)}` : ""}
        </p>
      </div>
      <div className="flex items-center justify-between gap-3">
      <ol className="flex gap-1" aria-label={`${habit.title}, last ${cells.length} days`}>
        {cells.map((c) => {
          const meta = c.status ? CELL[c.status] : null;
          const label = `${formatDateKey(c.date, { weekday: "short", month: "short", day: "numeric" })}: ${c.scheduled ? meta?.label ?? "" : "not scheduled"}${c.value ? ` (${c.value})` : ""}`;
          const adjustable = c.scheduled && c.status !== "completed" && c.status !== "rest";
          const box = c.scheduled
            ? <span className={cn("block size-5 rounded-[5px] border", meta?.cls, c.date === today && "ring-1 ring-gold/60 ring-offset-1 ring-offset-card")} />
            : <span className="flex size-5 items-center justify-center"><span className="size-1 rounded-full bg-line-strong" /></span>;
          return (
            <li key={c.date}>
              {adjustable ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild><button type="button" aria-label={`Adjust ${label}`} disabled={pending} className="block cursor-pointer rounded-[5px] focus-visible:outline-2 focus-visible:outline-gold">{box}</button></DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuLabel>{formatDateKey(c.date, { weekday: "long", month: "short", day: "numeric" })}</DropdownMenuLabel>
                    {c.status !== "excused" && <DropdownMenuItem onSelect={() => run(() => setCommitmentException({ clientId, habitId: habit.id, date: c.date, status: "excused" }))}>Excuse (not counted)</DropdownMenuItem>}
                    {c.status !== "rescheduled" && <DropdownMenuItem onSelect={() => run(() => setCommitmentException({ clientId, habitId: habit.id, date: c.date, status: "rescheduled" }))}>Mark rescheduled</DropdownMenuItem>}
                    {(c.status === "excused" || c.status === "rescheduled") && <DropdownMenuItem onSelect={() => run(() => setCommitmentException({ clientId, habitId: habit.id, date: c.date, status: "clear" }))}>Clear</DropdownMenuItem>}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : <span role="img" aria-label={label} title={label}>{box}</span>}
            </li>
          );
        })}
      </ol>
      <div className="flex w-20 shrink-0 justify-end gap-1">
        <CommitmentDialog clientId={clientId} today={today} habit={habit} faithEnabled={faithEnabled}>
          <Button size="icon" variant="ghost" aria-label={`Edit ${habit.title}`}><Pencil /></Button>
        </CommitmentDialog>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" aria-label={`More actions for ${habit.title}`} disabled={pending}><MoreHorizontal /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => run(() => endCommitment({ clientId, habitId: habit.id }), { undo: () => restartCommitment({ clientId, habitId: habit.id }) })}>
              <Square className="size-3.5" /> End commitment
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      </div>
    </li>
  );
}

export function EndedCommitment({ clientId, habit }: { clientId: string; habit: Habit }) {
  const { pending, run } = useAction();
  return (
    <li className="flex items-center justify-between gap-3 py-2 text-sm">
      <span className="min-w-0 truncate text-muted"><span className="mr-2 text-[0.6rem] uppercase tracking-[0.14em] text-subtle">{PILLAR_LABELS[habit.pillar]}</span>{habit.title}{habit.endDate && <span className="text-xs"> · ended {formatDateKey(habit.endDate)}</span>}</span>
      {!habit.oneTimeDate && (
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => restartCommitment({ clientId, habitId: habit.id }))}><RotateCcw /> Restart</Button>
      )}
    </li>
  );
}

export function RestDayPicker({ clientId, days }: { clientId: string; days: { date: DateKey; label: string; isRest: boolean; isToday: boolean }[] }) {
  const { pending, run } = useAction();
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Rest days">
      {days.map((d) => (
        <button key={d.date} type="button" disabled={pending} aria-pressed={d.isRest}
          aria-label={`${d.label}${d.isRest ? ", rest day" : ""}`}
          onClick={() => run(() => setRestDay({ clientId, date: d.date, on: !d.isRest }))}
          className={cn(
            "flex w-14 flex-col items-center rounded-lg border px-1 py-1.5 text-[0.65rem] cursor-pointer transition-colors disabled:opacity-60",
            d.isRest ? "border-gold/60 bg-gold-soft text-fg" : "border-line text-muted hover:border-line-strong",
            d.isToday && "ring-1 ring-gold/50",
          )}>
          <span>{formatDateKey(d.date, { weekday: "short" })}</span>
          <span className="tabular text-sm text-fg">{Number(d.date.slice(8))}</span>
          {d.isRest ? <Moon className="mt-0.5 size-3 text-gold" /> : <Check className="mt-0.5 size-3 opacity-0" />}
        </button>
      ))}
    </div>
  );
}

export function AddCommitmentButton(props: { clientId: string; today: DateKey; faithEnabled: boolean }) {
  return (
    <CommitmentDialog {...props}>
      <Button size="sm" variant="primary"><Plus /> Add commitment</Button>
    </CommitmentDialog>
  );
}

/** Day-letter header aligned with CommitmentRow's 7-day cells (desktop). */
export function DayHeader({ days }: { days: DateKey[] }) {
  return (
    <div className="hidden items-center gap-3 pb-1 md:flex" aria-hidden>
      <span className="flex-1" />
      <span className="flex gap-1">
        {days.map((d) => <span key={d} className="w-5 text-center text-[0.6rem] uppercase text-subtle">{formatDateKey(d, { weekday: "narrow" })}</span>)}
      </span>
      <span className="w-20" />
    </div>
  );
}

export type RoutineDay = { date: DateKey; label: string; sections: { key: string; label: string; items: { id: string; time: string | null; title: string; pillar: Pillar; reminder: boolean }[] }[] };

/** Read-only preview of the client's day, one weekday at a time (what they'll see on their Timeline). */
export function RoutinePreview({ days }: { days: RoutineDay[] }) {
  const [i, setI] = useState(0);
  const day = days[i];
  return (
    <div>
      <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Day of the week">
        {days.map((d, n) => (
          <button key={d.date} type="button" role="tab" aria-selected={n === i} onClick={() => setI(n)}
            className={cn("shrink-0 rounded-full border px-3 py-1 text-xs cursor-pointer", n === i ? "border-gold bg-gold text-black" : "border-line text-muted hover:border-line-strong")}>
            {d.label}
          </button>
        ))}
      </div>
      <div className="mt-4 space-y-4" role="tabpanel" data-testid="routine-preview">
        {day.sections.every((s) => !s.items.length) && <p className="text-sm text-muted">Nothing scheduled this day.</p>}
        {day.sections.filter((s) => s.items.length).map((s) => (
          <div key={s.key}>
            <p className="eyebrow !text-gold">{s.label}</p>
            <ul className="mt-1.5 divide-y divide-line">
              {s.items.map((it) => (
                <li key={it.id} className="flex items-center gap-3 py-1.5 text-sm">
                  <span className="tabular w-16 shrink-0 text-xs text-muted">{it.time ? formatHhmm(it.time) : "Anytime"}</span>
                  <span className="min-w-0 flex-1 truncate">{it.title}</span>
                  {it.reminder && <Bell className="size-3 text-gold" aria-label="Reminder on" />}
                  <span className="text-[0.65rem] text-gold/80">{PILLAR_LABELS[it.pillar]}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
