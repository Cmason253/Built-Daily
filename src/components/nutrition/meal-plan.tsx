import { cn } from "@/lib/utils";
import type { Allergen, Macro, PlanMeal } from "@/lib/domain/nutrition";

/** Targets vs the plan's actual totals: calories plus three macro bars. */
export function MacroSummary({ targets, totals, className }: { targets: Macro; totals?: Macro; className?: string }) {
  const rows: { key: keyof Macro; label: string; unit: string }[] = [
    { key: "protein", label: "Protein", unit: "g" },
    { key: "carbs", label: "Carbs", unit: "g" },
    { key: "fat", label: "Fat", unit: "g" },
  ];
  return (
    <div className={cn("grid grid-cols-2 gap-2 sm:grid-cols-4", className)} data-testid="macro-summary">
      <div className="rounded-xl border border-gold/30 bg-gold-soft p-3">
        <p className="eyebrow text-gold">Calories</p>
        <p className="display tabular mt-1 text-lg">{targets.kcal.toLocaleString()}</p>
        {totals && <p className="tabular text-[0.65rem] text-muted">plan {totals.kcal.toLocaleString()}</p>}
      </div>
      {rows.map((r) => (
        <div key={r.key} className="rounded-xl border border-line bg-surface p-3">
          <p className="eyebrow">{r.label}</p>
          <p className="display tabular mt-1 text-lg">{targets[r.key]}<span className="text-xs text-muted">{r.unit}</span></p>
          {totals && <p className="tabular text-[0.65rem] text-muted">plan {totals[r.key]}{r.unit}</p>}
        </div>
      ))}
    </div>
  );
}

export function MealPlanList({ meals }: { meals: PlanMeal[] }) {
  return (
    <ol className="space-y-3" data-testid="meal-plan">
      {meals.map((m) => (
        <li key={m.name} className="rounded-xl border border-line bg-surface p-4">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="display text-sm">{m.name}</h3>
            <p className="tabular text-[0.7rem] text-muted">{m.macro.kcal} kcal · P {m.macro.protein} · C {m.macro.carbs} · F {m.macro.fat}</p>
          </div>
          <ul className="mt-2 divide-y divide-line">
            {m.items.map((i, n) => (
              <li key={`${i.food}-${n}`} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
                <span>{i.name}</span>
                <span className="tabular shrink-0 text-right text-muted">{i.display}</span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

export function AllergenNote({ allergens }: { allergens: Allergen[] }) {
  if (!allergens.length) return null;
  return <p className="text-xs text-muted">Contains: {allergens.join(", ")}.</p>;
}

export const NUTRITION_DISCLAIMER =
  "General nutrition guidance from your mentor, not a prescribed diet or medical nutrition therapy. If you have a medical condition, a food allergy, are pregnant, or take medication affected by what you eat, check with your doctor or a registered dietitian first. Swap any food for one you prefer with similar protein.";
