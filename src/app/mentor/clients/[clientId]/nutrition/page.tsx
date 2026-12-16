import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { NutritionWeek } from "@/components/nutrition/nutrition-week";
import { NutritionPlanner } from "@/components/nutrition/nutrition-planner";
import { loadBody } from "@/lib/dal/body";
import { getClientDetail } from "@/lib/dal/mentor";
import { loadClientNutrition } from "@/lib/dal/nutrition";
import { formatHeight } from "@/lib/domain/body";
import { ACTIVITY_LEVELS } from "@/lib/domain/onboarding";

export const metadata: Metadata = { title: "Nutrition plan" };

export default async function MentorNutritionPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const d = await getClientDetail(clientId); // authorizes (notFound for others' clients)
  const { data, summary: s } = d;
  const [nv, body] = await Promise.all([loadClientNutrition(d.viewer, clientId), loadBody(d.viewer, clientId, data.clientProfile.weightFeaturesEnabled)]);
  const fitness = data.onboarding?.responses.fitness;
  const facts = [
    body.age !== null && { label: "Age", value: String(body.age) },
    body.stats.heightIn !== null && { label: "Height", value: formatHeight(body.stats.heightIn) },
    body.weight && { label: "Weight", value: `${body.weight.current.weightLb} lb` },
    fitness?.activityLevel && { label: "Activity", value: ACTIVITY_LEVELS[fitness.activityLevel] ?? fitness.activityLevel },
  ].filter(Boolean) as { label: string; value: string }[];

  return (
    <div className="space-y-5 animate-fade-up">
      <Link href={`/mentor/clients/${clientId}`} className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg"><ArrowLeft className="size-3.5" /> {s.name}</Link>
      <header>
        <p className="eyebrow">Nutrition</p>
        <h1 className="display mt-1 text-2xl">{s.firstName}&apos;s nutrition plan</h1>
        <p className="mt-1 text-sm text-muted">Type the daily calories and pick a template. The day of meals is scaled to match, and {s.firstName} sees it as soon as you save.</p>
      </header>

      {!data.clientProfile.nutritionFeaturesEnabled && (
        <p className="rounded-xl border border-warning/30 bg-warning-soft p-3 text-sm text-warning" data-testid="nutrition-off">
          {s.firstName} has nutrition turned off. You can still save a plan; they&apos;ll see it when they turn nutrition on in Settings.
        </p>
      )}

      {(facts.length > 0 || fitness?.fitnessGoals || fitness?.nutritionHabits || fitness?.hasLimitations) && (
        <section className="rounded-2xl border border-line bg-card p-5" aria-label="Client context">
          {facts.length > 0 && (
            <dl className="flex flex-wrap gap-x-8 gap-y-3">
              {facts.map((f) => <div key={f.label}><dt className="eyebrow">{f.label}</dt><dd className="mt-1 text-sm">{f.value}</dd></div>)}
            </dl>
          )}
          {fitness?.fitnessGoals && <p className="mt-3 text-sm"><span className="text-muted">Fitness goals: </span>{fitness.fitnessGoals}</p>}
          {fitness?.nutritionHabits && <p className="mt-1 text-sm"><span className="text-muted">Eating habits: </span>{fitness.nutritionHabits}</p>}
          {fitness?.hasLimitations && <p className="mt-2 text-xs text-warning">Reported a physical limitation or health condition. Ask them to check with their doctor before big nutrition changes.</p>}
        </section>
      )}

      {nv.plan && <NutritionWeek view={nv} title="Last 7 days" />}

      <NutritionPlanner clientId={clientId} firstName={s.firstName} plan={nv.plan} />
    </div>
  );
}
