"use client";

import { ChevronRight, Utensils } from "lucide-react";
import Link from "next/link";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { ScheduledMeal } from "@/lib/domain/nutrition";
import { formatHhmm } from "@/lib/domain/routine";
import { cn } from "@/lib/utils";

/**
 * A meal from the client's nutrition plan, on the daily timeline. Informational: meals aren't
 * commitments and don't count toward Daily Execution. Tap to see the foods and portions.
 */
export function TimelineMeal({ meal, showTime = false, className }: { meal: ScheduledMeal; showTime?: boolean; className?: string }) {
  const { macro, items } = meal.meal;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" data-testid="timeline-meal" aria-label={`${meal.name} at ${formatHhmm(meal.time)}: see foods`}
          className={cn("flex w-full items-center gap-3 rounded-xl border border-dashed border-line-strong bg-surface px-4 py-3 text-left transition-colors hover:border-gold/50", className)}>
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-gold-soft text-gold"><Utensils className="size-3.5" aria-hidden /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm">{showTime && <span className="tabular mr-1.5 text-muted">{formatHhmm(meal.time)}</span>}{meal.name}</span>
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
  );
}
