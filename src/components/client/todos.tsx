"use client";

import { Check, ListPlus, Pencil, Trash2 } from "lucide-react";
import { useOptimistic, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { weekdayOf } from "@/lib/domain/dates";
import { formatHhmm } from "@/lib/domain/routine";
import type { ClientTodo } from "@/lib/domain/todos";
import { WEEKDAYS, WEEK_ORDER } from "@/lib/domain/workouts";
import { cn } from "@/lib/utils";
import { deleteMyTodo, saveMyTodo, setMyTodoDone } from "@/server/todo-actions";

export function repeatLabel(t: Pick<ClientTodo, "oneTimeDate" | "daysOfWeek">): string {
  if (t.oneTimeDate) return "Today only";
  if (t.daysOfWeek.length === 7) return "Every day";
  const wk = [1, 2, 3, 4, 5];
  if (t.daysOfWeek.length === 5 && wk.every((d) => t.daysOfWeek.includes(d))) return "Weekdays";
  return WEEK_ORDER.filter((d) => t.daysOfWeek.includes(d)).map((d) => WEEKDAYS[d]).join(", ");
}

/** Add or edit one of the client's own to-dos. */
export function TodoDialog({ today, todo, trigger }: { today: string; todo?: ClientTodo; trigger: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [repeat, setRepeat] = useState<"once" | "days">("once");
  const [days, setDays] = useState<number[]>([]);
  const [pending, start] = useTransition();
  const reset = () => {
    setTitle(todo?.title ?? "");
    setTime(todo?.scheduledTime ?? "");
    setRepeat(todo && !todo.oneTimeDate ? "days" : "once");
    setDays(todo?.daysOfWeek.length ? todo.daysOfWeek : [weekdayOf(today)]);
  };
  const run = (fn: () => Promise<{ ok: boolean; message?: string; error?: string }>) => start(async () => {
    const r = await fn();
    if (!r.ok) { toast.error(r.error ?? "Something went wrong."); return; }
    if (r.message) toast.success(r.message);
    setOpen(false);
  });
  const save = () => run(() => saveMyTodo({
    id: todo?.id, title, scheduledTime: time || null, repeat,
    date: todo?.oneTimeDate && todo.oneTimeDate >= today ? todo.oneTimeDate : today, daysOfWeek: repeat === "days" ? days : [],
  }));
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) reset(); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogTitle>{todo ? "Edit to-do" : "Add to my day"}</DialogTitle>
        <DialogDescription>Your own to-do. It sits on your timeline and doesn&apos;t change your Daily Execution score.</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <div>
            <label htmlFor="todo-title" className="text-sm">What is it?</label>
            <Input id="todo-title" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Pick up kids, call Mom, meal prep" className="mt-1.5" autoFocus />
          </div>
          <div>
            <label htmlFor="todo-time" className="text-sm">Time <span className="text-subtle">(optional)</span></label>
            <div className="mt-1.5 flex items-center gap-2">
              <Input id="todo-time" type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} className="h-9 w-32 tabular" />
              {time && <Button type="button" size="sm" variant="ghost" onClick={() => setTime("")}>No set time</Button>}
            </div>
          </div>
          <fieldset>
            <legend className="text-sm">How often</legend>
            <div role="radiogroup" className="mt-1.5 flex gap-2">
              {(["once", "days"] as const).map((r) => (
                <button key={r} type="button" role="radio" aria-checked={repeat === r} onClick={() => setRepeat(r)}
                  className={cn("rounded-lg border px-3 py-1.5 text-sm", repeat === r ? "border-gold bg-gold-soft text-fg" : "border-line text-muted hover:text-fg")}>
                  {r === "once" ? "Just today" : "Repeat on days"}
                </button>
              ))}
            </div>
            {repeat === "days" && (
              <div role="group" aria-label="Repeat days" className="mt-3 grid grid-cols-7 gap-1">
                {WEEK_ORDER.map((d) => (
                  <button key={d} type="button" aria-pressed={days.includes(d)} onClick={() => setDays((cur) => cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d])}
                    className={cn("h-9 w-full rounded-lg border text-xs", days.includes(d) ? "border-gold bg-gold text-[#0d0d0d] font-semibold" : "border-line text-muted hover:text-fg")}>
                    {WEEKDAYS[d]}
                  </button>
                ))}
              </div>
            )}
          </fieldset>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {todo ? (
              <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => run(() => deleteMyTodo({ id: todo.id }))} className="text-warning">
                <Trash2 className="size-3.5" aria-hidden /> Delete
              </Button>
            ) : <span />}
            <Button type="submit" variant="primary" disabled={pending || !title.trim() || (repeat === "days" && days.length === 0)}>{todo ? "Save" : "Add"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AddTodoButton({ today }: { today: string }) {
  return (
    <TodoDialog today={today} trigger={
      <Button type="button" size="sm" variant="secondary" aria-label="Add to my day"><ListPlus className="size-4" aria-hidden /> Add<span className="hidden sm:inline"> to my day</span></Button>
    } />
  );
}

/** One of the client's own to-dos on their timeline: tick it, or tap to edit. */
export function TimelineTodo({ todo, done, today, showTime = false }: { todo: ClientTodo; done: boolean; today: string; showTime?: boolean }) {
  const [checked, setChecked] = useOptimistic(done);
  const [pending, start] = useTransition();
  const toggle = () => start(async () => {
    setChecked(!checked);
    const r = await setMyTodoDone({ id: todo.id, done: !checked });
    if (!r.ok) toast.error(r.error);
  });
  return (
    <div data-testid="timeline-todo" data-done={checked || undefined}
      className={cn("flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3", checked && "border-dashed")}>
      <button type="button" onClick={toggle} disabled={pending} aria-pressed={checked} aria-label={checked ? `Undo ${todo.title}` : `Done: ${todo.title}`}
        className={cn("grid size-7 shrink-0 cursor-pointer place-items-center rounded-md border-2 transition-colors", checked ? "border-gold bg-gold text-[#0d0d0d]" : "border-line-strong hover:border-gold")}>
        {checked && <Check className="size-4" strokeWidth={3} />}
      </button>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-sm", checked && "text-muted line-through decoration-line-strong")}>{showTime && todo.scheduledTime && <span className="tabular mr-1.5 text-muted">{formatHhmm(todo.scheduledTime)}</span>}{todo.title}</span>
        <span className="block text-[0.7rem] text-subtle">My to-do · {repeatLabel(todo)}</span>
      </span>
      <TodoDialog today={today} todo={todo} trigger={
        <button type="button" aria-label={`Edit ${todo.title}`} className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-subtle hover:bg-elevated hover:text-fg"><Pencil className="size-3.5" aria-hidden /></button>
      } />
    </div>
  );
}
