"use client";

import { Check, ChevronRight, Utensils } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import Link from "next/link";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { ScheduledMeal } from "@/lib/domain/nutrition";
import { formatHhmm } from "@/lib/domain/routine";
import { cn } from "@/lib/utils";
import { setMealEaten } from "@/server/nutrition-actions";

/**
 * A meal from the client's nutrition plan, on the daily timeline. The client can tick it off as eaten;
 * that's optional and never counts toward Daily Execution. Tap the meal for foods and portions.
 */
export function TimelineMeal({ meal, done = false, showTime = false, className }: { meal: ScheduledMeal; done?: boolean; showTime?: boolean; className?: string }) {
  const { macro, items } = meal.meal;
  const [eaten, setEaten] = useOptimistic(done);
  const [pending, start] = useTransition();
  const toggle = () => start(async () => {
    setEaten(!eaten);
    const r = await setMealEaten({ mealIndex: meal.index, done: !eaten });
    if (!r.ok) toast.error(r.error);
    else if (r.message) toast.success(r.message);
  });
  return (
    <div data-testid="timeline-meal" data-eaten={eaten || undefined}
      className={cn("flex w-full items-center gap-3 rounded-xl border border-dashed bg-surface px-4 py-3 transition-colors", eaten ? "border-gold/40" : "border-line-strong hover:border-gold/50", className)}>
      <button type="button" onClick={toggle} disabled={pending} aria-pressed={eaten}
        aria-label={eaten ? `Undo ${meal.name}` : `Ate ${meal.name}`}
        className={cn("grid size-7 shrink-0 place-items-center rounded-full border-2 transition-colors cursor-pointer", eaten ? "border-gold bg-gold text-[#0d0d0d]" : "border-dashed border-line-strong text-gold hover:border-gold")}>
        {eaten ? <Check className="size-4" strokeWidth={3} /> : <Utensils className="size-3" aria-hidden />}
      </button>
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" aria-label={`${meal.name} at ${formatHhmm(meal.time)}: see foods`} className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer">
          <span className="min-w-0 flex-1">
            <span className={cn("block text-sm", eaten && "text-muted")}>{showTime && <span className="tabular mr-1.5 text-muted">{formatHhmm(meal.time)}</span>}{meal.name}</span>
            <span className="block truncate text-xs text-muted">{items.map((i) => i.name).join(", ")}</span>
            <span className="tabular mt-1 block text-[0.7rem] font-medium tracking-wide text-gold/90">{macro.kcal} kcal · {macro.protein}g protein</span>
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
        <Link href="/client/nutrition" className="mt-4 inline-flex items-center gap-1 text-sm text-gold hover:underline">
          Swap foods or log today&apos;s nutrition <ChevronRight className="size-3.5" aria-hidden />
        </Link>
      </DialogContent>
    </Dialog>
    </div>
  );
}
