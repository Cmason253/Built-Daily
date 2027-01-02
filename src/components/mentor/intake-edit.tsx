"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { ACTIVITY_LEVELS, TRAINING_TIMES, type IntakeSection, type OnboardingResponses } from "@/lib/domain/onboarding";
import { WEEKDAYS, WEEK_ORDER } from "@/lib/domain/workouts";
import { cn } from "@/lib/utils";
import { saveIntakeSection } from "@/server/intake-actions";

const TITLE: Record<IntakeSection, string> = { anchors: "Daily schedule", personal: "About them", fitness: "Fitness", training: "Training schedule" };

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return <div><Label htmlFor={id}>{label}</Label><div className="mt-1.5">{children}</div></div>;
}
const area = "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm focus:border-gold focus:outline-none";

/** Mentor edits one section of a client's intake. Saved answers feed the next AI routine draft. */
export function IntakeEditButton({ clientId, section, responses, label }: { clientId: string; section: IntakeSection; responses: OnboardingResponses; label?: string }) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useAction();
  const p = responses.personal, f = responses.fitness, t = responses.training, a = responses.anchors;
  const [personal, setPersonal] = useState({ occupation: "", isBusinessOwner: false, familyResponsibilities: "", typicalDay: "", currentPriorities: "", whyNow: "", desiredOutcomes: "" });
  const [fitness, setFitness] = useState({ activityLevel: "light" as keyof typeof ACTIVITY_LEVELS, trainingExperience: "", fitnessGoals: "", equipment: "", sleepHours: "", nutritionHabits: "", hasLimitations: false, limitationsNote: "" });
  const [training, setTraining] = useState({ days: [] as number[], timeOfDay: "morning" as keyof typeof TRAINING_TIMES, minutesPerSession: "45" });
  const [anchors, setAnchors] = useState({ wakeTime: "", bedTime: "", workStart: "", workEnd: "" });
  const reset = () => {
    setPersonal({ occupation: p?.occupation ?? "", isBusinessOwner: p?.isBusinessOwner ?? false, familyResponsibilities: p?.familyResponsibilities ?? "", typicalDay: p?.typicalDay ?? "", currentPriorities: p?.currentPriorities ?? "", whyNow: p?.whyNow ?? "", desiredOutcomes: p?.desiredOutcomes ?? "" });
    setFitness({ activityLevel: f?.activityLevel ?? "light", trainingExperience: f?.trainingExperience ?? "", fitnessGoals: f?.fitnessGoals ?? "", equipment: f?.equipment ?? "", sleepHours: f?.sleepHours ? String(f.sleepHours) : "", nutritionHabits: f?.nutritionHabits ?? "", hasLimitations: f?.hasLimitations ?? false, limitationsNote: f?.limitationsNote ?? "" });
    setTraining({ days: t?.days ?? [], timeOfDay: t?.timeOfDay ?? "morning", minutesPerSession: String(t?.minutesPerSession ?? 45) });
    setAnchors({ wakeTime: a?.wakeTime ?? "", bedTime: a?.bedTime ?? "", workStart: a?.workStart ?? "", workEnd: a?.workEnd ?? "" });
  };
  const nul = (s: string) => (s ? s : null);
  const save = () => run(() => {
    if (section === "personal") return saveIntakeSection({ section, clientId, data: personal });
    if (section === "fitness") return saveIntakeSection({ section, clientId, data: { ...fitness, sleepHours: fitness.sleepHours ? Number(fitness.sleepHours) : null } });
    if (section === "training") return saveIntakeSection({ section, clientId, data: { ...training, minutesPerSession: Number(training.minutesPerSession) || 45 } });
    return saveIntakeSection({ section, clientId, data: { wakeTime: nul(anchors.wakeTime), bedTime: nul(anchors.bedTime), workStart: nul(anchors.workStart), workEnd: nul(anchors.workEnd) } });
  }, { onSuccess: () => setOpen(false) });
  const id = (k: string) => `intake-${section}-${k}`;

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) reset(); }}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" aria-label={`Edit ${TITLE[section]}`}><Pencil /> {label ?? "Edit"}</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogTitle>{TITLE[section]}</DialogTitle>
        <DialogDescription>Fill in or fix what they missed. The next AI routine draft uses it. Marked as updated by you.</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
          {section === "anchors" && (
            <div className="grid grid-cols-2 gap-3">
              {([["wakeTime", "Wakes up"], ["bedTime", "Goes to bed"], ["workStart", "Work starts"], ["workEnd", "Work ends"]] as const).map(([k, l]) => (
                <Field key={k} id={id(k)} label={l}>
                  <Input id={id(k)} type="time" step={300} value={anchors[k]} onChange={(e) => setAnchors({ ...anchors, [k]: e.target.value })} className="tabular" />
                </Field>
              ))}
            </div>
          )}
          {section === "personal" && (
            <>
              <Field id={id("occ")} label="Occupation"><Input id={id("occ")} maxLength={120} value={personal.occupation} onChange={(e) => setPersonal({ ...personal, occupation: e.target.value })} /></Field>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--color-gold)]" checked={personal.isBusinessOwner} onChange={(e) => setPersonal({ ...personal, isBusinessOwner: e.target.checked })} /> Business owner</label>
              {([["familyResponsibilities", "Family responsibilities", 1000], ["typicalDay", "Typical day", 1500], ["currentPriorities", "Current priorities", 1500], ["whyNow", "Why now", 1500], ["desiredOutcomes", "Desired outcomes", 1500]] as const).map(([k, l, max]) => (
                <Field key={k} id={id(k)} label={l}><textarea id={id(k)} rows={3} maxLength={max} className={area} value={personal[k]} onChange={(e) => setPersonal({ ...personal, [k]: e.target.value })} /></Field>
              ))}
            </>
          )}
          {section === "fitness" && (
            <>
              <Field id={id("act")} label="Activity level">
                <select id={id("act")} className={cn(area, "h-10")} value={fitness.activityLevel} onChange={(e) => setFitness({ ...fitness, activityLevel: e.target.value as keyof typeof ACTIVITY_LEVELS })}>
                  {Object.entries(ACTIVITY_LEVELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </Field>
              <Field id={id("equip")} label="Equipment they have"><textarea id={id("equip")} rows={2} maxLength={500} className={area} placeholder="e.g. Dumbbells 10–40 lb, resistance bands, pull-up bar" value={fitness.equipment} onChange={(e) => setFitness({ ...fitness, equipment: e.target.value })} /></Field>
              <Field id={id("exp")} label="Training experience"><textarea id={id("exp")} rows={2} maxLength={500} className={area} value={fitness.trainingExperience} onChange={(e) => setFitness({ ...fitness, trainingExperience: e.target.value })} /></Field>
              <Field id={id("goals")} label="Fitness goals"><textarea id={id("goals")} rows={2} maxLength={1000} className={area} value={fitness.fitnessGoals} onChange={(e) => setFitness({ ...fitness, fitnessGoals: e.target.value })} /></Field>
              <Field id={id("sleep")} label="Sleep (hours a night)"><Input id={id("sleep")} type="number" min={3} max={12} step={0.5} value={fitness.sleepHours} onChange={(e) => setFitness({ ...fitness, sleepHours: e.target.value })} className="w-28 tabular" /></Field>
              <Field id={id("nut")} label="Nutrition habits"><textarea id={id("nut")} rows={2} maxLength={1000} className={area} value={fitness.nutritionHabits} onChange={(e) => setFitness({ ...fitness, nutritionHabits: e.target.value })} /></Field>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--color-gold)]" checked={fitness.hasLimitations} onChange={(e) => setFitness({ ...fitness, hasLimitations: e.target.checked })} /> Has injuries or limitations</label>
              {fitness.hasLimitations && <Field id={id("lim")} label="Limitations"><textarea id={id("lim")} rows={2} maxLength={1000} className={area} value={fitness.limitationsNote} onChange={(e) => setFitness({ ...fitness, limitationsNote: e.target.value })} /></Field>}
            </>
          )}
          {section === "training" && (
            <>
              <div>
                <p className="text-sm">Training days</p>
                <div role="group" aria-label="Training days" className="mt-1.5 grid grid-cols-7 gap-1">
                  {WEEK_ORDER.map((d) => (
                    <button key={d} type="button" aria-pressed={training.days.includes(d)} onClick={() => setTraining({ ...training, days: training.days.includes(d) ? training.days.filter((x) => x !== d) : [...training.days, d] })}
                      className={cn("h-9 rounded-lg border text-xs", training.days.includes(d) ? "border-gold bg-gold font-semibold text-[#0d0d0d]" : "border-line text-muted hover:text-fg")}>{WEEKDAYS[d]}</button>
                  ))}
                </div>
              </div>
              <Field id={id("tod")} label="Time of day">
                <select id={id("tod")} className={cn(area, "h-10")} value={training.timeOfDay} onChange={(e) => setTraining({ ...training, timeOfDay: e.target.value as keyof typeof TRAINING_TIMES })}>
                  {Object.entries(TRAINING_TIMES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </Field>
              <Field id={id("min")} label="Minutes per session"><Input id={id("min")} type="number" min={10} max={180} step={5} value={training.minutesPerSession} onChange={(e) => setTraining({ ...training, minutesPerSession: e.target.value })} className="w-28 tabular" /></Field>
            </>
          )}
          <div className="flex justify-end pt-1">
            <Button type="submit" variant="primary" disabled={pending || (section === "training" && training.days.length === 0)}>Save</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
