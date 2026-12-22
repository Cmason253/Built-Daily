import { Salad } from "lucide-react";
import type { Metadata } from "next";
import { BodyTabs } from "@/components/client/body-tabs";
import { ClientMealPlan } from "@/components/nutrition/client-meal-plan";
import { NUTRITION_DISCLAIMER, AllergenNote, MacroSummary } from "@/components/nutrition/meal-plan";
import { NutritionCheckinCard, NutritionToggle } from "@/components/nutrition/nutrition-checkin";
import { NutritionWeek } from "@/components/nutrition/nutrition-week";
import { EmptyState } from "@/components/ui/empty-state";
import { getClientHome } from "@/lib/dal/client";
import { loadClientNutrition } from "@/lib/dal/nutrition";
import { addDays } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Nutrition" };

export default async function ClientNutritionPage() {
  const h = await getClientHome();
  const enabled = h.data.clientProfile.nutritionFeaturesEnabled;
  const header = (
    <header className="space-y-4">
      <div><p className="eyebrow">Body</p><h1 className="display mt-2 text-2xl">Nutrition</h1></div>
      <BodyTabs active="nutrition" />
    </header>
  );
  if (!enabled) {
    return (
      <div className="space-y-6 animate-fade-up">
        {header}
        <section className="rounded-2xl border border-line bg-card p-6 text-center" data-testid="nutrition-disabled">
          <Salad className="mx-auto size-8 text-gold" strokeWidth={1.5} />
          <p className="mt-3 text-sm">Nutrition is turned off.</p>
          <p className="mt-1 text-xs text-muted">Turn it on to see the meal plan your mentor builds for you and log a quick daily check-in.</p>
          <div className="mt-4"><NutritionToggle on={false} compact /></div>
        </section>
      </div>
    );
  }
  const nv = await loadClientNutrition(h.viewer, h.viewer.id);
  const yesterday = nv.recent.find((c) => c.date === addDays(nv.today, -1)) ?? null;
  return (
    <div className="space-y-6 animate-fade-up">
      {header}
      <NutritionCheckinCard today={nv.todays} yesterday={yesterday} proteinTarget={nv.plan?.targets.protein ?? null} waterGoal={nv.plan?.waterGlasses ?? 8} meals={nv.plan ? { ticked: nv.meals.today, total: nv.plan.meals.length } : undefined} />
      <NutritionWeek view={nv} />
      {nv.plan ? (
        <section className="space-y-4" aria-label="Your meal plan">
          <div>
            <h2 className="display text-lg">Your daily plan</h2>
            <p className="text-xs text-muted">{nv.plan.name}</p>
          </div>
          <MacroSummary targets={nv.plan.targets} />
          {nv.plan.notes && <p className="rounded-xl border border-gold/25 bg-gold-soft p-3 text-sm"><span className="text-gold">From your mentor: </span>{nv.plan.notes}</p>}
          <ClientMealPlan plan={nv.plan} />
          <AllergenNote allergens={nv.plan.allergens} />
        </section>
      ) : (
        <EmptyState icon={Salad} title="No meal plan yet" description="Your mentor will add one. You can still check in each day." />
      )}
      <p className="text-[0.7rem] leading-relaxed text-subtle">{NUTRITION_DISCLAIMER}</p>
    </div>
  );
}
