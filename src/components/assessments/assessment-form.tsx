"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { ASSESSMENT_DISCLAIMER } from "@/lib/domain/assessments";
import { ASSESSMENT_AREAS, type AssessmentArea } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { submitAssessment } from "@/server/assessment-actions";

const HINTS: Record<AssessmentArea, string> = {
  mentalWellbeing: "How settled and clear-headed you feel day to day.",
  physicalFitness: "Strength, energy and how your body feels.",
  nutritionHabits: "How well your eating supports you.",
  personalDiscipline: "Following through on what you say you'll do.",
  professionalFulfillment: "How your work or business feels right now.",
  workLifeBalance: "Time and energy for family, rest and yourself.",
  selfConfidence: "Trust in yourself and your decisions.",
  personalDirection: "Clarity on where you're heading.",
};

/** 1–10 self-ratings for the eight areas. Shared by the client and a coach completing it with them. */
export function AssessmentForm({
  clientId, assessmentId, baseline, coachFor, redirectTo,
}: {
  clientId: string;
  assessmentId: string;
  /** Previous (baseline) ratings, shown for reference. */
  baseline?: Partial<Record<AssessmentArea, number>>;
  /** When a coach fills it in with the client: the client's first name. */
  coachFor?: string;
  redirectTo: string;
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [scores, setScores] = useState<Partial<Record<AssessmentArea, number>>>({});
  const remaining = ASSESSMENT_AREAS.filter((a) => !scores[a.key]).length;

  return (
    <form
      action={() => run(() => submitAssessment({ clientId, assessmentId, scores: scores as Record<AssessmentArea, number> }), { onSuccess: () => { router.push(redirectTo); router.refresh(); } })}
      className="space-y-6"
    >
      <p className="rounded-xl border border-line bg-surface p-3 text-xs text-muted">
        {coachFor ? `Enter ${coachFor}'s own ratings. Don't rate on their behalf. ` : ""}{ASSESSMENT_DISCLAIMER}
      </p>
      {ASSESSMENT_AREAS.map(({ key, label }) => (
        <fieldset key={key}>
          <legend className="flex w-full items-baseline justify-between gap-3">
            <span className="text-sm font-medium">{label}</span>
            {baseline?.[key] !== undefined && <span className="tabular text-[0.65rem] text-subtle">Baseline {baseline[key]}</span>}
          </legend>
          <p className="mt-0.5 text-xs text-muted">{HINTS[key]}</p>
          <div className="mt-2 grid grid-cols-10 gap-1" role="radiogroup" aria-label={label}>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" role="radio" aria-checked={scores[key] === n} aria-label={`${label}: ${n}`}
                onClick={() => setScores({ ...scores, [key]: n })}
                className={cn(
                  "h-10 rounded-lg border text-sm tabular cursor-pointer transition-colors",
                  scores[key] === n ? "border-gold bg-gold font-semibold text-[#0d0d0d]" : scores[key] && n < scores[key]! ? "border-gold/30 bg-gold-soft text-fg" : "border-line text-muted hover:border-line-strong",
                )}>
                {n}
              </button>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[0.6rem] text-subtle"><span>Not at all</span><span>Completely</span></div>
        </fieldset>
      ))}
      <div className="sticky bottom-20 -mx-5 border-t border-line bg-bg/95 px-5 py-4 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:p-0">
        <Button type="submit" variant="primary" className="w-full md:w-auto" disabled={pending || remaining > 0}>
          {pending ? "Saving…" : remaining > 0 ? `${remaining} left to rate` : "Submit self-assessment"}
        </Button>
      </div>
    </form>
  );
}
