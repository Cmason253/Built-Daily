"use client";

import { ArrowLeftRight, Leaf, RotateCcw, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { formatHhmm } from "@/lib/domain/routine";
import { useAction } from "@/components/shared/use-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { buildPlan, CALORIE_MAX, CALORIE_MIN, defaultMealTime, effectiveSwaps, mealSchedule, getTemplate, NUTRITION_TEMPLATES, slotRole, swapOptions, type NutritionPlan, type PlanItem, type Swaps } from "@/lib/domain/nutrition";
import { cn } from "@/lib/utils";
import { assignNutritionPlan, removeNutritionPlan } from "@/server/nutrition-actions";
import { AllergenNote, MacroSummary, MealPlanList } from "./meal-plan";
import { SwapPicker } from "./swap-picker";

/**
 * Mentor: type calories, pick a template, see the scaled day instantly, save it to the client.
 * The preview runs the same pure planner the server uses, so what you see is what gets saved.
 */
export function NutritionPlanner({ clientId, firstName, plan }: { clientId: string; firstName: string; plan: NutritionPlan | null }) {
  const [calories, setCalories] = useState(String(plan?.calories ?? 2000));
  const [templateKey, setTemplateKey] = useState(plan?.templateKey ?? NUTRITION_TEMPLATES[0].key);
  const [water, setWater] = useState(String(plan?.waterGlasses ?? 8));
  const [notes, setNotes] = useState(plan?.notes ?? "");
  const [swaps, setSwaps] = useState<Swaps>(plan ? effectiveSwaps(plan) : {});
  const [swapping, setSwapping] = useState<PlanItem | null>(null);
  /** Meal times by meal index; "" = default for that meal. */
  const [times, setTimes] = useState<string[]>(plan?.mealTimes.map((t) => t ?? "") ?? []);
  const chooseTemplate = (key: string) => {
    if (key === templateKey) return;
    setTemplateKey(key); setSwaps(key === plan?.templateKey ? effectiveSwaps(plan) : {});
    setTimes(key === plan?.templateKey ? plan.mealTimes.map((t) => t ?? "") : []);
  };
  const { pending, run } = useAction();

  const cal = Number(calories);
  const valid = Number.isInteger(cal) && cal >= CALORIE_MIN && cal <= CALORIE_MAX;
  const preview = useMemo(() => (valid ? buildPlan(templateKey, cal, swaps) : null), [valid, templateKey, cal, swaps]);
  const swapCount = Object.keys(preview?.swaps ?? swaps).length;
  const sameSwaps = (a: Swaps, b: Swaps) => Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => b[k] === v);
  const waterN = Math.min(20, Math.max(4, Math.round(Number(water) || 8)));
  const mealTimes = (preview?.meals ?? []).map((_, i) => times[i] || null);
  // Times the client moved meals to (only shown while the meals are the same ones).
  const moved = plan && preview && templateKey === plan.templateKey
    ? mealSchedule(plan).reduce<(string | null)[]>((acc, m) => { acc[m.index] = m.moved ? m.time : null; return acc; }, [])
    : [];
  const sameTimes = !!plan && mealTimes.every((t, i) => (plan.mealTimes[i] ?? null) === t);
  const unchanged = sameTimes && !!plan && plan.calories === cal && plan.templateKey === templateKey && plan.waterGlasses === waterN && (plan.notes ?? "") === notes.trim() && sameSwaps(effectiveSwaps(plan), preview?.swaps ?? swaps);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <section className="space-y-5">
        <div className="rounded-2xl border border-line bg-card p-5">
          <Label htmlFor="calories">Daily calories</Label>
          <div className="mt-2 flex items-center gap-3">
            <Input
              id="calories" inputMode="numeric" value={calories} onChange={(e) => setCalories(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))}
              className="h-12 max-w-40 text-lg tabular" aria-invalid={!valid} data-testid="calorie-input"
            />
            <span className="text-sm text-muted">kcal / day</span>
          </div>
          <p className={cn("mt-2 text-xs", valid ? "text-subtle" : "text-danger")}>
            {valid ? "Type the target. Macros and portions update instantly." : `Enter ${CALORIE_MIN.toLocaleString()}–${CALORIE_MAX.toLocaleString()} calories.`}
          </p>
        </div>

        <div>
          <p className="eyebrow mb-2">Template</p>
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Meal template" data-testid="nutrition-templates">
            {NUTRITION_TEMPLATES.map((t) => {
              const on = t.key === templateKey;
              return (
                <button
                  key={t.key} type="button" role="radio" aria-checked={on} onClick={() => chooseTemplate(t.key)}
                  className={cn("rounded-xl border p-3 text-left transition-colors", on ? "border-gold bg-gold-soft" : "border-line bg-surface hover:border-line-strong")}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className={cn("text-sm font-medium", on && "text-gold")}>{t.name}</span>
                    {t.tags[0] && <Badge tone={on ? "gold" : "neutral"}>{t.tags[0] === "Vegetarian" && <Leaf className="size-3" />}{t.tags[0]}</Badge>}
                  </span>
                  <span className="mt-1 block text-xs text-muted">{t.description}</span>
                  <span className="tabular mt-2 block text-[0.7rem] text-subtle">P {t.split.protein}% · C {t.split.carbs}% · F {t.split.fat}%</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-4 rounded-2xl border border-line bg-card p-5 sm:grid-cols-[8rem_1fr]">
          <div>
            <Label htmlFor="water">Water goal</Label>
            <div className="mt-2 flex items-center gap-2">
              <Input id="water" inputMode="numeric" value={water} onChange={(e) => setWater(e.target.value.replace(/[^0-9]/g, "").slice(0, 2))} className="w-16 tabular" />
              <span className="text-xs text-muted">glasses</span>
            </div>
          </div>
          <div>
            <Label htmlFor="nutrition-notes">Note to {firstName} <span className="text-subtle">(optional)</span></Label>
            <Textarea id="nutrition-notes" value={notes} onChange={(e) => setNotes(e.target.value.slice(0, 1000))} rows={2} className="mt-2" placeholder="e.g. Swap salmon for chicken any night. Eat the snack before training." />
          </div>
        </div>

        {preview && (
          <div className="rounded-2xl border border-line bg-card p-5" data-testid="meal-times">
            <p className="text-sm font-medium">Meal times</p>
            <p className="mt-0.5 text-xs text-muted">Meals show on {firstName}&apos;s daily timeline at these times. Leave blank for the default.</p>
            <ul className="mt-3 space-y-2">
              {preview.meals.map((m, i) => (
                <li key={i} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <Label htmlFor={`meal-time-${i}`} className="text-sm">{m.name}</Label>
                  <div className="flex items-center gap-2">
                    <Input id={`meal-time-${i}`} type="time" step={300} value={times[i] ?? ""} aria-label={`${m.name} time`}
                      onChange={(e) => setTimes((cur) => { const next = [...cur]; next[i] = e.target.value; return next; })} className="h-9 w-32 tabular" />
                    {!times[i] && <span className="w-20 text-xs text-subtle">{formatHhmm(defaultMealTime(m.name, i, preview.meals))}</span>}
                    {times[i] && <button type="button" className="w-20 text-left text-xs text-muted hover:text-fg" onClick={() => setTimes((cur) => { const next = [...cur]; next[i] = ""; return next; })}>Use default</button>}
                  </div>
                  {moved[i] && <p className="basis-full text-right text-xs text-gold" data-testid="client-moved-meal">{firstName} eats this at {formatHhmm(moved[i]!)}</p>}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary" disabled={!valid || pending || unchanged} data-testid="save-nutrition"
            onClick={() => run(() => assignNutritionPlan({ clientId, templateKey, calories: cal, waterGlasses: waterN, notes: notes.trim() || null, swaps: preview?.swaps ?? {}, mealTimes }))}
          >
            {plan ? "Update plan" : `Assign to ${firstName}`}
          </Button>
          {plan && (
            <Button variant="ghost" disabled={pending} onClick={() => { if (confirm(`Remove ${firstName}'s nutrition plan? Their check-in history stays.`)) run(() => removeNutritionPlan({ clientId })); }}>
              <Trash2 /> Remove plan
            </Button>
          )}
          {unchanged && <span className="text-xs text-muted">This is {firstName}&apos;s current plan.</span>}
        </div>
      </section>

      <section className="space-y-4" aria-label="Plan preview" data-testid="nutrition-preview">
        {preview ? (
          <>
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="eyebrow">Preview</p>
                <h2 className="display mt-1 text-lg">{preview.name} · {preview.calories.toLocaleString()} kcal</h2>
              </div>
              {preview.vegetarian && <Badge tone="success"><Leaf className="size-3" /> Vegetarian</Badge>}
            </div>
            <MacroSummary targets={preview.targets} totals={preview.totals} />
            <div className="flex items-center justify-between gap-3 text-xs text-muted">
              <span>Tap <ArrowLeftRight className="inline size-3" /> to swap a food. Portions re-balance to stay on target.</span>
              {swapCount > 0 && <Button size="sm" variant="ghost" onClick={() => setSwaps({})}><RotateCcw /> Undo {swapCount} swap{swapCount === 1 ? "" : "s"}</Button>}
            </div>
            <MealPlanList meals={preview.meals} action={(item) => item.slot && (
              <Button size="icon" variant="ghost" className="size-7" aria-label={`Swap ${item.name}`} onClick={() => setSwapping(item)}><ArrowLeftRight /></Button>
            )} />
            <AllergenNote allergens={preview.allergens} />
            <p className="text-xs text-subtle">Portions use standard food values and are rounded to amounts people can measure, so totals land within a few percent of target. Check allergies and any medical limitations before assigning.</p>
          </>
        ) : (
          <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">Enter a calorie target to see the plan.</p>
        )}
      </section>

      <SwapPicker
        open={!!swapping?.slot}
        title={`Swap ${swapping?.name ?? ""}`}
        role={swapping?.slot ? slotRole(getTemplate(templateKey)!, swapping.slot) : null}
        options={swapping?.slot && valid ? swapOptions(templateKey, cal, swaps, swapping.slot) : []}
        onClose={() => setSwapping(null)}
        onPick={(food) => {
          const slot = swapping!.slot!;
          const t = getTemplate(templateKey)!;
          const [mi, ii] = slot.split(".").map(Number);
          const next = { ...swaps };
          if (food === t.meals[mi].items[ii].food) delete next[slot]; else next[slot] = food;
          setSwaps(next); setSwapping(null);
        }}
      />
    </div>
  );
}
