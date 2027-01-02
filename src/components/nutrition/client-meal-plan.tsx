"use client";

import { ArrowLeftRight, RotateCcw } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { effectiveSwaps, getTemplate, slotRole, swapOptions, type NutritionPlan, type PlanItem } from "@/lib/domain/nutrition";
import { resetMySwaps, swapMyFood } from "@/server/nutrition-actions";
import { MealPlanList } from "./meal-plan";
import { SwapPicker } from "./swap-picker";

/** The client's plan with their own swap buttons. Only on-target options are offered; the server re-checks. */
export function ClientMealPlan({ plan }: { plan: NutritionPlan }) {
  const [swapping, setSwapping] = useState<PlanItem | null>(null);
  const { pending, run } = useAction();
  const t = getTemplate(plan.templateKey);
  const swaps = effectiveSwaps(plan);
  const count = Object.keys(plan.clientSwaps).length;
  const canSwap = !!t && plan.meals.some((m) => m.items.some((i) => i.slot));

  return (
    <>
      {canSwap && (
        <div className="flex items-center justify-between gap-3 text-xs text-muted">
          <span>Don&apos;t like something? Tap <ArrowLeftRight className="inline size-3" /> to swap it.</span>
          {count > 0 && <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => resetMySwaps())}><RotateCcw /> Undo my swaps</Button>}
        </div>
      )}
      <MealPlanList meals={plan.meals} action={canSwap ? (item) => item.slot && (
        <Button size="icon" variant="ghost" className="size-7" aria-label={`Swap ${item.name}`} onClick={() => setSwapping(item)}><ArrowLeftRight /></Button>
      ) : undefined} />
      {t && (
        <SwapPicker
          clientMode
          open={!!swapping?.slot}
          pending={pending}
          title={`Swap ${swapping?.name ?? ""}`}
          role={swapping?.slot ? slotRole(t, swapping.slot) : null}
          options={swapping?.slot ? swapOptions(plan.templateKey, plan.calories, swaps, swapping.slot, plan.edits) : []}
          onClose={() => setSwapping(null)}
          onPick={(food) => run(() => swapMyFood({ slot: swapping!.slot!, food }), { onSuccess: () => setSwapping(null) })}
        />
      )}
    </>
  );
}
