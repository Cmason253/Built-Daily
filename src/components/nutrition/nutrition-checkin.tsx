"use client";

import { Check, Minus, Plus } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { PLAN_RATING_LABELS, suggestedPlanRating, type NutritionCheckin } from "@/lib/domain/nutrition";
import { cn } from "@/lib/utils";
import { saveNutritionCheckin, setNutritionEnabled } from "@/server/nutrition-actions";

/** The 15-second daily nutrition check-in. Editable for today and yesterday. */
export function NutritionCheckinCard({ today, yesterday, proteinTarget, waterGoal, meals }: {
  today: NutritionCheckin | null; yesterday: NutritionCheckin | null; proteinTarget: number | null; waterGoal: number;
  /** Meals ticked off today, to pre-fill today's rating when there's no check-in yet. */
  meals?: { ticked: number; total: number };
}) {
  const suggested = meals ? suggestedPlanRating(meals.ticked, meals.total) : null;
  const toForm = (c: NutritionCheckin | null, isToday = true) => {
    const f = baseForm(c);
    return !c && isToday && suggested ? { ...f, planRating: suggested } : f;
  };
  const [day, setDay] = useState<"today" | "yesterday">("today");
  const saved = day === "today" ? today : yesterday;
  const [form, setForm] = useState(() => toForm(today));
  const { pending, run } = useAction();
  const switchDay = (d: "today" | "yesterday") => { setDay(d); setForm(toForm(d === "today" ? today : yesterday, d === "today")); };
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <section className="rounded-2xl border border-line bg-card p-5" data-testid="nutrition-checkin">
      <div className="flex items-center justify-between gap-3">
        <h2 className="display text-sm">Nutrition check-in</h2>
        <div className="flex rounded-lg border border-line p-0.5 text-xs" role="tablist" aria-label="Day">
          {(["today", "yesterday"] as const).map((d) => (
            <button key={d} type="button" role="tab" aria-selected={day === d} onClick={() => switchDay(d)}
              className={cn("rounded-md px-2.5 py-1 capitalize", day === d ? "bg-elevated text-fg" : "text-muted")}>{d}</button>
          ))}
        </div>
      </div>
      {saved && <p className="mt-1 flex items-center gap-1 text-xs text-gold"><Check className="size-3.5" /> Checked in. Change anything and save again.</p>}

      {!saved && day === "today" && meals && meals.ticked > 0 && <p className="mt-1 text-xs text-muted" data-testid="meals-prefill">You checked off {meals.ticked} of {meals.total} meals today, so we filled in your rating. Change it if it&apos;s off.</p>}
      <fieldset className="mt-4">
        <legend className="text-sm">How closely did you follow your plan?</legend>
        <div className="mt-2 grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Plan rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={form.planRating === n} aria-label={`${n}: ${PLAN_RATING_LABELS[n]}`} onClick={() => set("planRating", n)}
              className={cn("rounded-lg border py-2.5 text-center", form.planRating === n ? "border-gold bg-gold-soft text-gold" : "border-line bg-surface text-muted hover:text-fg")}>
              <span className="tabular block text-base">{n}</span>
              <span className="block text-[0.6rem] leading-tight">{PLAN_RATING_LABELS[n]}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <div className="mt-4 space-y-3">
        <label className="flex items-center gap-3 text-sm">
          <Checkbox checked={form.proteinHit} onCheckedChange={(v) => set("proteinHit", v === true)} aria-label="Hit protein" />
          Hit my protein{proteinTarget ? ` (${proteinTarget} g)` : ""}
        </label>
        <label className="flex items-center gap-3 text-sm">
          <Checkbox checked={form.produce} onCheckedChange={(v) => set("produce", v === true)} aria-label="Fruit and vegetables" />
          Had fruit or vegetables
        </label>
        <div className="flex items-center justify-between gap-3 text-sm">
          <span>Water <span className="text-xs text-muted">goal {waterGoal} glasses</span></span>
          <div className="flex items-center gap-2">
            <Button type="button" size="icon" variant="secondary" aria-label="One less glass" onClick={() => set("waterGlasses", Math.max(0, form.waterGlasses - 1))}><Minus /></Button>
            <span className={cn("tabular w-8 text-center text-base", form.waterGlasses >= waterGoal && "text-gold")} data-testid="water-count">{form.waterGlasses}</span>
            <Button type="button" size="icon" variant="secondary" aria-label="One more glass" onClick={() => set("waterGlasses", Math.min(30, form.waterGlasses + 1))}><Plus /></Button>
          </div>
        </div>
      </div>

      <Button variant="primary" className="mt-5 w-full" disabled={pending || form.planRating === 0}
        onClick={() => run(() => saveNutritionCheckin({ day, planRating: form.planRating, proteinHit: form.proteinHit, produce: form.produce, waterGlasses: form.waterGlasses }))}>
        {saved ? "Update check-in" : "Save check-in"}
      </Button>
    </section>
  );
}

function baseForm(c: NutritionCheckin | null) {
  return { planRating: c?.planRating ?? 0, proteinHit: c?.proteinHit ?? false, produce: c?.produce ?? false, waterGlasses: c?.waterGlasses ?? 0 };
}

export function NutritionToggle({ on, compact = false }: { on: boolean; compact?: boolean }) {
  const { pending, run } = useAction();
  if (compact) {
    return <Button variant="primary" disabled={pending} onClick={() => run(() => setNutritionEnabled(true))}>Turn on nutrition</Button>;
  }
  return (
    <label className="flex items-start gap-3">
      <Checkbox checked={on} disabled={pending} onCheckedChange={(v) => run(() => setNutritionEnabled(v === true))} aria-label="Nutrition" className="mt-0.5" />
      <span>
        <span className="block text-sm font-medium">Nutrition</span>
        <span className="block text-xs text-muted">Your meal plan and the daily nutrition check-in. Turn off any time; your plan stays saved.</span>
      </span>
    </label>
  );
}
