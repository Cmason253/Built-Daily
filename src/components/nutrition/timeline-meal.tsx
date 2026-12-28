"use client";

import { Check, ChevronRight, Clock, Utensils } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";
import Link from "next/link";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { ScheduledMeal } from "@/lib/domain/nutrition";
import { formatHhmm } from "@/lib/domain/routine";
import { cn } from "@/lib/utils";
import { setMealEaten, setMyMealTime } from "@/server/nutrition-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * A meal from the client's nutrition plan, on the daily timeline. The client can tick it off as eaten;
 * that's optional and never counts toward Daily Execution. Tap the meal for foods and portions.
 */
export function TimelineMeal({ meal, done = false, next = false, showTime = false, className }: { meal: ScheduledMeal; done?: boolean; next?: boolean; showTime?: boolean; className?: string }) {
  const { macro, items } = meal.meal;
  const [eaten, setEaten] = useOptimistic(done);
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [time, setTime] = useState(meal.time);
  const [saving, startSave] = useTransition();
  const saveTime = (t: string | null) => startSave(async () => {
    const r = await setMyMealTime({ mealIndex: meal.index, time: t });
    if (!r.ok) { toast.error(r.error); return; }
    if (r.message) toast.success(r.message);
    setOpen(false);
  });
  const toggle = () => start(async () => {
    setEaten(!eaten);
    const r = await setMealEaten({ mealIndex: meal.index, done: !eaten });
    if (!r.ok) toast.error(r.error);
    else if (r.message) toast.success(r.message);
  });
  return (
    <div data-testid="timeline-meal" data-eaten={eaten || undefined} data-next={(next && !eaten) || undefined} aria-current={next && !eaten ? "step" : undefined}
      className={cn("flex w-full items-center gap-3 rounded-xl border bg-surface px-4 py-3 transition-colors", eaten ? "border-dashed border-gold/40" : next ? "border-gold/70 bg-card shadow-[0_0_0_1px_rgba(197,167,109,0.35)]" : "border-dashed border-line-strong hover:border-gold/50", className)}>
      <button type="button" onClick={toggle} disabled={pending} aria-pressed={eaten}
        aria-label={eaten ? `Undo ${meal.name}` : `Ate ${meal.name}`}
        className={cn("grid size-7 shrink-0 place-items-center rounded-full border-2 transition-colors cursor-pointer", eaten ? "border-gold bg-gold text-[#0d0d0d]" : "border-dashed border-line-strong text-gold hover:border-gold")}>
        {eaten ? <Check className="size-4" strokeWidth={3} /> : <Utensils className="size-3" aria-hidden />}
      </button>
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setTime(meal.time); }}>
      <DialogTrigger asChild>
        <button type="button" aria-label={`${meal.name} at ${formatHhmm(meal.time)}: see foods`} className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer">
          <span className="min-w-0 flex-1">
            {next && !eaten && <span className="eyebrow mb-0.5 block !text-[0.6rem] !text-gold">Up next</span>}
            <span className={cn("block text-sm", eaten && "text-muted")}>{showTime && <span className="tabular mr-1.5 text-muted">{formatHhmm(meal.time)}</span>}{meal.name}</span>
            <span className="block truncate text-xs text-muted">{items.map((i) => i.name).join(", ")}</span>
            <span className="tabular mt-1 block text-[0.7rem] font-medium tracking-wide text-gold/90">{macro.kcal} kcal · {macro.protein}g protein{meal.moved && <span className="ml-1.5 font-normal text-subtle" data-testid="meal-moved">· your time</span>}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-subtle" aria-hidden />
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogTitle>{meal.name} · {formatHhmm(meal.time)}</DialogTitle>
        <DialogDescription className="tabular">{macro.kcal} kcal · P {macro.protein}g · C {macro.carbs}g · F {macro.fat}g</DialogDescription>
        <ul className="mt-3 divide-y divide-line" data-testid="timeline-meal-foods">
          {items.map((i, n) => (
            <li key={`${i.food}-${n}`} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span>{i.name}</span><span className="tabular text-muted">{i.display}</span>
            </li>
          ))}
        </ul>
        <form className="mt-4 rounded-xl border border-line bg-surface p-3" data-testid="meal-time-form"
          onSubmit={(e) => { e.preventDefault(); saveTime(time === meal.planTime ? null : time); }}>
          <label htmlFor={`my-meal-time-${meal.index}`} className="flex items-center gap-1.5 text-sm"><Clock className="size-3.5 text-gold" aria-hidden /> When do you eat this?</label>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Input id={`my-meal-time-${meal.index}`} type="time" step={300} required value={time} onChange={(e) => setTime(e.target.value)} className="h-9 w-32 tabular" aria-label={`My time for ${meal.name}`} />
            <Button type="submit" size="sm" variant="secondary" disabled={saving || !time || time === meal.time}>Save time</Button>
            {meal.moved && <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={() => saveTime(null)}>Reset to {formatHhmm(meal.planTime)}</Button>}
          </div>
          <p className="mt-1.5 text-xs text-muted">{meal.moved ? `Your mentor's plan says ${formatHhmm(meal.planTime)}. They'll see you moved it.` : "Moves it on your timeline only. Your mentor will see the change."}</p>
        </form>
        <Link href="/client/nutrition" className="mt-4 inline-flex items-center gap-1 text-sm text-gold hover:underline">
          Swap foods or log today&apos;s nutrition <ChevronRight className="size-3.5" aria-hidden />
        </Link>
      </DialogContent>
    </Dialog>
    </div>
  );
}
