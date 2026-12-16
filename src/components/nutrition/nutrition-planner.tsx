"use client";

import { ArrowLeftRight, Leaf, RotateCcw, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { buildPlan, CALORIE_MAX, CALORIE_MIN, FOODS, getTemplate, NUTRITION_TEMPLATES, slotRole, SWAP_GROUPS, type NutritionPlan, type PlanItem, type Swaps } from "@/lib/domain/nutrition";
import { cn } from "@/lib/utils";
import { assignNutritionPlan, removeNutritionPlan } from "@/server/nutrition-actions";
import { AllergenNote, MacroSummary, MealPlanList } from "./meal-plan";

/**
 * Mentor: type calories, pick a template, see the scaled day instantly, save it to the client.
 * The preview runs the same pure planner the server uses, so what you see is what gets saved.
 */
export function NutritionPlanner({ clientId, firstName, plan }: { clientId: string; firstName: string; plan: NutritionPlan | null }) {
  const [calories, setCalories] = useState(String(plan?.calories ?? 2000));
  const [templateKey, setTemplateKey] = useState(plan?.templateKey ?? NUTRITION_TEMPLATES[0].key);
  const [water, setWater] = useState(String(plan?.waterGlasses ?? 8));
  const [notes, setNotes] = useState(plan?.notes ?? "");
  const [swaps, setSwaps] = useState<Swaps>(plan?.swaps ?? {});
  const [swapping, setSwapping] = useState<PlanItem | null>(null);
  const chooseTemplate = (key: string) => { if (key !== templateKey) { setTemplateKey(key); setSwaps(key === plan?.templateKey ? (plan.swaps ?? {}) : {}); } };
  const { pending, run } = useAction();

  const cal = Number(calories);
  const valid = Number.isInteger(cal) && cal >= CALORIE_MIN && cal <= CALORIE_MAX;
  const preview = useMemo(() => (valid ? buildPlan(templateKey, cal, swaps) : null), [valid, templateKey, cal, swaps]);
  const swapCount = Object.keys(preview?.swaps ?? swaps).length;
  const sameSwaps = (a: Swaps, b: Swaps) => Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => b[k] === v);
  const waterN = Math.min(20, Math.max(4, Math.round(Number(water) || 8)));
  const unchanged = !!plan && plan.calories === cal && plan.templateKey === templateKey && plan.waterGlasses === waterN && (plan.notes ?? "") === notes.trim() && sameSwaps(plan.swaps ?? {}, preview?.swaps ?? swaps);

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

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary" disabled={!valid || pending || unchanged} data-testid="save-nutrition"
            onClick={() => run(() => assignNutritionPlan({ clientId, templateKey, calories: cal, waterGlasses: waterN, notes: notes.trim() || null, swaps: preview?.swaps ?? {} }))}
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

      <SwapDialog
        item={swapping}
        role={swapping?.slot ? slotRole(getTemplate(templateKey)!, swapping.slot) : null}
        onClose={() => setSwapping(null)}
        onPick={(food) => {
          const slot = swapping!.slot!;
          const next = { ...swaps };
          if (food === (swapping!.original ?? swapping!.food)) delete next[slot]; else next[slot] = food;
          setSwaps(next); setSwapping(null);
        }}
      />
    </div>
  );
}

const GROUP_LABEL = { protein: "protein", carb: "carb", fat: "fat", fixed: "vegetable" } as const;

function SwapDialog({ item, role, onClose, onPick }: { item: PlanItem | null; role: ReturnType<typeof slotRole>; onClose: () => void; onPick: (food: string) => void }) {
  const original = item ? (item.original ?? item.food) : null;
  return (
    <Dialog open={!!item && !!role} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md" data-testid="swap-dialog">
        <DialogTitle>Swap {item?.name}</DialogTitle>
        <DialogDescription>Pick another {role ? GROUP_LABEL[role] : ""}. Portions across the day re-balance so calories and macros stay on target.</DialogDescription>
        <ul className="mt-4 max-h-[60vh] space-y-1 overflow-y-auto" role="listbox" aria-label="Foods">
          {role && SWAP_GROUPS[role].map((id) => {
            const f = FOODS[id];
            const current = id === item?.food;
            return (
              <li key={id}>
                <button type="button" role="option" aria-selected={current} disabled={current} onClick={() => onPick(id)}
                  className={cn("flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left text-sm", current ? "border-gold bg-gold-soft text-gold" : "border-line bg-surface hover:border-line-strong")}>
                  <span>{f.name}</span>
                  <span className="text-[0.65rem] uppercase tracking-wide text-muted">{current ? "current" : id === original ? "original" : f.allergens?.join(", ") ?? ""}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
