"use client";
import { CalendarCheck, Check, Phone, ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";
import type { AgreementDoc } from "@/lib/domain/agreements";
import { ACTIVITY_LEVELS, TRAINING_TIMES, type ActivityLevel, type DayAnchors, type FitnessAnswers, type PersonalAnswers, type TrainingTime } from "@/lib/domain/onboarding";
import type { ProgramWeek } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import {
  acceptAgreements,
  bookWeeklySessions,
  confirmAccount,
  finishOnboarding,
  saveBaselineGoals,
  saveFitness,
  savePersonal,
  saveTraining,
} from "@/server/onboarding-actions";

const DAYS = [
  { d: 1, s: "Mon" }, { d: 2, s: "Tue" }, { d: 3, s: "Wed" }, { d: 4, s: "Thu" }, { d: 5, s: "Fri" }, { d: 6, s: "Sat" }, { d: 0, s: "Sun" },
];

/** Runs an onboarding action, then moves to the next step. */
function useStep() {
  const router = useRouter();
  const { pending, run } = useAction();
  const submit = (fn: Parameters<typeof run>[0], to = "/onboarding") => run(fn, { onSuccess: () => { router.push(to); router.refresh(); } });
  return { pending, submit };
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

function Continue({ pending, label = "Continue", disabled }: { pending: boolean; label?: string; disabled?: boolean }) {
  return (
    <div className="sticky bottom-0 -mx-5 mt-8 border-t border-line bg-bg/95 px-5 py-4 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:p-0">
      <Button type="submit" variant="primary" className="w-full md:w-auto" disabled={pending || disabled}>{pending ? "Saving…" : label}</Button>
    </div>
  );
}

// 1 ─────────────────────────────────────────────────────────────────────────────
export function AccountStep({ email, timezone }: { email: string; timezone: string }) {
  const { pending, submit } = useStep();
  return (
    <form action={() => submit(confirmAccount)}>
      <div className="rounded-xl border border-line bg-surface p-4 text-sm">
        <p className="flex items-center gap-2 text-success"><Check className="size-4" /> Your account is ready</p>
        <dl className="mt-3 space-y-2 text-xs">
          <div className="flex justify-between gap-3"><dt className="text-muted">Email</dt><dd>{email}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Time zone</dt><dd>{timezone.replace("_", " ")}</dd></div>
        </dl>
      </div>
      <p className="mt-4 text-sm text-muted">The next steps take about 10 minutes. Your answers are saved as you go and are only visible to you and your mentor.</p>
      <Continue pending={pending} label="Let's begin" />
    </form>
  );
}

// 2–4 ───────────────────────────────────────────────────────────────────────────
export function AgreementStep({ step, docs }: { step: "agreement" | "privacy" | "scope"; docs: AgreementDoc[] }) {
  const { pending, submit } = useStep();
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const all = docs.every((d) => checked[d.type]);
  return (
    <form action={() => submit(() => acceptAgreements({ step, accepted: true }))}>
      <div className="space-y-6">
        {docs.map((doc) => (
          <section key={doc.type} aria-labelledby={`${doc.type}-title`}>
            {docs.length > 1 && <h2 id={`${doc.type}-title`} className="mb-3 text-sm font-medium">{doc.title}</h2>}
            <div className="max-h-[50vh] space-y-4 overflow-y-auto rounded-xl border border-line bg-surface p-4" tabIndex={0} aria-label={`${doc.title} text`}>
              {doc.sections.map((s) => (
                <div key={s.heading}>
                  <h3 className="text-xs uppercase tracking-[0.14em] text-gold">{s.heading}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-fg/90">{s.body}</p>
                </div>
              ))}
              <p className="text-[0.65rem] text-subtle">Version {doc.version}</p>
            </div>
            <label className="mt-3 flex cursor-pointer items-start gap-3 text-sm">
              <Checkbox checked={!!checked[doc.type]} onCheckedChange={(v) => setChecked({ ...checked, [doc.type]: v === true })} aria-label={doc.acceptLabel} className="mt-0.5" />
              <span>{doc.acceptLabel}</span>
            </label>
          </section>
        ))}
        {step === "scope" && (
          <div className="flex gap-3 rounded-xl border border-gold/25 bg-gold-soft p-4 text-sm">
            <Phone className="mt-0.5 size-4 shrink-0 text-gold" />
            <p>In a crisis, call or text <strong>988</strong> (Suicide &amp; Crisis Lifeline). In an emergency, call <strong>911</strong>. BUILT DAILY messaging is not monitored continuously.</p>
          </div>
        )}
      </div>
      <Continue pending={pending} label="Accept & continue" disabled={!all} />
    </form>
  );
}

// 5 ─────────────────────────────────────────────────────────────────────────────
export function PersonalStep({ defaults, saved, anchors }: { defaults: { occupation: string | null; isBusinessOwner: boolean | null }; saved?: PersonalAnswers; anchors?: DayAnchors }) {
  const { pending, submit } = useStep();
  const [owner, setOwner] = useState(saved?.isBusinessOwner ?? defaults.isBusinessOwner ?? false);
  return (
    <form
      action={(f) => {
        const s = (k: string) => String(f.get(k) ?? "");
        submit(() => savePersonal({
          occupation: s("occupation"), isBusinessOwner: owner, familyResponsibilities: s("family"), typicalDay: s("typicalDay"),
          currentPriorities: s("priorities"), whyNow: s("whyNow"), desiredOutcomes: s("outcomes"),
          anchors: { wakeTime: s("wakeTime") || null, bedTime: s("bedTime") || null, workStart: s("workStart") || null, workEnd: s("workEnd") || null },
        }));
      }}
      className="space-y-5"
    >
      {saved && <p className="rounded-lg border border-gold/30 bg-gold-soft px-4 py-3 text-xs text-gold">Filled in from your application. Review, change anything, and continue.</p>}
      <Field id="occupation" label="What do you do?"><Input id="occupation" name="occupation" defaultValue={saved?.occupation ?? defaults.occupation ?? ""} maxLength={120} placeholder="e.g. Owner, landscaping company" required /></Field>
      <label className="flex cursor-pointer items-center gap-3 text-sm">
        <Checkbox checked={owner} onCheckedChange={(v) => setOwner(v === true)} aria-label="I own a business" /> I own a business
      </label>
      <Field id="family" label="Family responsibilities" hint="Optional. Helps us plan realistic commitments."><Textarea id="family" name="family" defaultValue={saved?.familyResponsibilities ?? ""} rows={2} maxLength={1000} /></Field>
      <Field id="typicalDay" label="What does a typical weekday look like?"><Textarea id="typicalDay" name="typicalDay" defaultValue={saved?.typicalDay ?? ""} rows={3} maxLength={1500} required /></Field>
      <fieldset className="rounded-xl border border-line bg-surface p-4">
        <legend className="px-1 text-sm">Your usual weekday times <span className="text-subtle">(optional)</span></legend>
        <p className="text-xs text-muted">Your mentor builds your routine around these.</p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {([["wakeTime", "Wake up"], ["bedTime", "Go to bed"], ["workStart", "Work starts"], ["workEnd", "Work ends"]] as const).map(([k, l]) => (
            <Field key={k} id={k} label={l}><Input id={k} name={k} type="time" step={300} defaultValue={anchors?.[k] ?? ""} className="tabular" /></Field>
          ))}
        </div>
      </fieldset>
      <Field id="priorities" label="Current priorities" hint="Optional."><Textarea id="priorities" name="priorities" defaultValue={saved?.currentPriorities ?? ""} rows={2} maxLength={1500} /></Field>
      <Field id="whyNow" label="Why mentorship, and why now?"><Textarea id="whyNow" name="whyNow" defaultValue={saved?.whyNow ?? ""} rows={3} maxLength={1500} required /></Field>
      <Field id="outcomes" label="What do you want to be true in eight weeks?"><Textarea id="outcomes" name="outcomes" defaultValue={saved?.desiredOutcomes ?? ""} rows={3} maxLength={1500} required /></Field>
      <Continue pending={pending} />
    </form>
  );
}

// 6 ─────────────────────────────────────────────────────────────────────────────
export function FitnessStep({ saved }: { saved?: FitnessAnswers }) {
  const { pending, submit } = useStep();
  const [limits, setLimits] = useState(saved?.hasLimitations ?? false);
  const [ack, setAck] = useState(false);
  const [skipWeight, setSkipWeight] = useState(false);
  return (
    <form
      action={(f) => {
        const s = (k: string) => String(f.get(k) ?? "");
        submit(() => saveFitness({
          activityLevel: s("activity") as ActivityLevel, trainingExperience: s("experience"), fitnessGoals: s("fitnessGoals"), equipment: s("equipment"),
          sleepHours: s("sleep") ? Number(s("sleep")) : null, nutritionHabits: s("nutrition"), hasLimitations: limits, limitationsNote: s("limitsNote"),
          professionalReviewAcknowledged: ack,
          body: { birthDate: s("birthDate"), heightFt: s("heightFt"), heightIn: s("heightIn"), weightLb: s("weightLb"), skipWeight },
        }));
      }}
      className="space-y-5"
    >
      {saved && <p className="rounded-lg border border-gold/30 bg-gold-soft px-4 py-3 text-xs text-gold">Filled in from your application. Review, change anything, and continue.</p>}
      <p className="text-xs text-muted">Self-reported, for coaching only. Your mentor doesn&apos;t diagnose or treat any condition.</p>
      <fieldset className="space-y-4 rounded-xl border border-line bg-surface p-4">
        <legend className="px-1 text-sm font-medium">Your starting point</legend>
        <Field id="birthDate" label="Date of birth"><Input id="birthDate" name="birthDate" type="date" required className="max-w-48" /></Field>
        <div className="space-y-1.5">
          <Label htmlFor="heightFt">Height</Label>
          <div className="flex items-center gap-2">
            <Input id="heightFt" name="heightFt" type="number" inputMode="numeric" min={3} max={7} required aria-label="Height, feet" className="w-16" />
            <span className="text-xs text-muted">ft</span>
            <Input id="heightIn" name="heightIn" type="number" inputMode="decimal" min={0} max={11.5} step={0.5} aria-label="Height, inches" className="w-16" />
            <span className="text-xs text-muted">in</span>
          </div>
        </div>
        {!skipWeight && (
          <Field id="weightLb" label="Current weight (lb)">
            <Input id="weightLb" name="weightLb" type="number" inputMode="decimal" min={60} max={700} step={0.1} required className="w-32" />
          </Field>
        )}
        <label className="flex cursor-pointer items-start gap-3 text-sm text-muted">
          <Checkbox checked={skipWeight} onCheckedChange={(v) => setSkipWeight(v === true)} aria-label="I'd rather not share my weight" className="mt-0.5" />
          <span>I&apos;d rather not share my weight</span>
        </label>
        <p className="text-xs text-muted">Private to you and your mentor. After onboarding you can add before and current photos from your Progress tab.</p>
      </fieldset>
      <Field id="activity" label="Current activity level">
        <NativeSelect id="activity" name="activity" defaultValue={saved?.activityLevel ?? "light"}>
          {Object.entries(ACTIVITY_LEVELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </NativeSelect>
      </Field>
      <Field id="experience" label="Training experience" hint="Optional. Sports, gym, programs you've followed."><Textarea id="experience" name="experience" defaultValue={saved?.trainingExperience ?? ""} rows={2} maxLength={1000} /></Field>
      <Field id="fitnessGoals" label="Fitness goals"><Textarea id="fitnessGoals" name="fitnessGoals" defaultValue={saved?.fitnessGoals ?? ""} rows={2} maxLength={1000} required /></Field>
      <Field id="equipment" label="Equipment you can use" hint="Optional. Gym, home dumbbells, bodyweight only…"><Input id="equipment" name="equipment" defaultValue={saved?.equipment ?? ""} maxLength={500} /></Field>
      <Field id="sleep" label="Average sleep (hours per night)" hint="Optional."><Input id="sleep" name="sleep" defaultValue={saved?.sleepHours ?? ""} type="number" min={3} max={12} step={0.5} inputMode="decimal" className="w-32" /></Field>
      <Field id="nutrition" label="General eating habits" hint="Optional. No calorie counts needed."><Textarea id="nutrition" name="nutrition" defaultValue={saved?.nutritionHabits ?? ""} rows={2} maxLength={1000} /></Field>
      <div className="space-y-3 rounded-xl border border-line bg-surface p-4">
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <Checkbox checked={limits} onCheckedChange={(v) => setLimits(v === true)} aria-label="I have an injury, condition or limitation" className="mt-0.5" />
          <span>I have an injury, health condition or physical limitation my mentor should know about.</span>
        </label>
        {limits && (
          <>
            <Field id="limitsNote" label="Briefly, what should your mentor know?" hint="Share only what you're comfortable with."><Textarea id="limitsNote" name="limitsNote" defaultValue={saved?.limitationsNote ?? ""} rows={2} maxLength={1000} /></Field>
            <div className="flex gap-2 text-xs text-warning"><ShieldAlert className="size-4 shrink-0" />Please check with a qualified health professional before starting or changing your training.</div>
            <label className="flex cursor-pointer items-start gap-3 text-sm">
              <Checkbox checked={ack} onCheckedChange={(v) => setAck(v === true)} aria-label="I will check with a qualified professional" className="mt-0.5" />
              <span>I&apos;ll check with a qualified professional before changing my training.</span>
            </label>
          </>
        )}
      </div>
      <Continue pending={pending} disabled={limits && !ack} />
    </form>
  );
}

// 7 ─────────────────────────────────────────────────────────────────────────────
const PILLARS = [
  { p: "purpose" as const, label: "Purpose", placeholder: "e.g. Hire an operations manager by March" },
  { p: "body" as const, label: "Body", placeholder: "e.g. Train three times a week for eight weeks" },
  { p: "mind" as const, label: "Mind", placeholder: "e.g. Protect a 30-minute morning routine" },
];
export function GoalsStep() {
  const { pending, submit } = useStep();
  return (
    <form
      action={(f) => {
        const goals = PILLARS.map(({ p }) => ({ pillar: p, title: String(f.get(`goal-${p}`) ?? "").trim(), why: String(f.get(`why-${p}`) ?? "") })).filter((g) => g.title);
        submit(() => saveBaselineGoals({ goals }));
      }}
      className="space-y-5"
    >
      <p className="text-sm text-muted">One goal per pillar is plenty. You&apos;ll refine these with your mentor in week one. The first one becomes your primary goal.</p>
      {PILLARS.map(({ p, label, placeholder }) => (
        <fieldset key={p} className="space-y-2 rounded-xl border border-line bg-surface p-4">
          <legend className="px-1 text-xs uppercase tracking-[0.14em] text-gold">{label}</legend>
          <Field id={`goal-${p}`} label={`${label} goal`}><Input id={`goal-${p}`} name={`goal-${p}`} maxLength={160} placeholder={placeholder} /></Field>
          <Field id={`why-${p}`} label="Why it matters" hint="Optional."><Input id={`why-${p}`} name={`why-${p}`} maxLength={500} /></Field>
        </fieldset>
      ))}
      <Continue pending={pending} />
    </form>
  );
}

// 8 ─────────────────────────────────────────────────────────────────────────────
export function TrainingStep({ defaults }: { defaults: { nutrition: boolean; weight: boolean; faith: boolean } }) {
  const { pending, submit } = useStep();
  const [days, setDays] = useState<number[]>([1, 3, 5]);
  const [prefs, setPrefs] = useState({ nutrition: defaults.nutrition, weight: defaults.weight, faith: defaults.faith });
  const toggle = (d: number) => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d]);
  const pref = (k: keyof typeof prefs, label: string, hint: string) => (
    <label className="flex cursor-pointer items-start gap-3 text-sm">
      <Checkbox checked={prefs[k]} onCheckedChange={(v) => setPrefs({ ...prefs, [k]: v === true })} aria-label={label} className="mt-0.5" />
      <span>{label}<span className="block text-xs text-muted">{hint}</span></span>
    </label>
  );
  return (
    <form
      action={(f) => submit(() => saveTraining({
        days, timeOfDay: String(f.get("timeOfDay")) as TrainingTime, minutesPerSession: Number(f.get("minutes")),
        nutritionFeaturesEnabled: prefs.nutrition, weightFeaturesEnabled: prefs.weight, faithCommitmentsEnabled: prefs.faith,
      }))}
      className="space-y-6"
    >
      <div>
        <Label>Training days</Label>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Training days">
          {DAYS.map(({ d, s }) => (
            <button key={d} type="button" onClick={() => toggle(d)} aria-pressed={days.includes(d)}
              className={cn("w-14 rounded-xl border py-2 text-xs cursor-pointer transition-colors", days.includes(d) ? "border-gold/60 bg-gold-soft text-fg" : "border-line text-muted")}>
              {s}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-muted">Choose what&apos;s realistic. Rest days are part of the plan.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="timeOfDay" label="Usual time">
          <NativeSelect id="timeOfDay" name="timeOfDay" defaultValue="morning">
            {Object.entries(TRAINING_TIMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </NativeSelect>
        </Field>
        <Field id="minutes" label="Minutes per session"><Input id="minutes" name="minutes" type="number" min={10} max={180} step={5} defaultValue={45} required /></Field>
      </div>
      <fieldset className="space-y-4 rounded-xl border border-line bg-surface p-4">
        <legend className="px-1 text-xs uppercase tracking-[0.14em] text-gold">Features</legend>
        {pref("nutrition", "Nutrition & hydration tracking", "Your mentor can give you a simple meal plan and you log a quick daily check-in. Turn off any time.")}
        {pref("weight", "Body weight & measurements", "Optional and private. Turn off any time.")}
        {pref("faith", "Faith & spiritual commitments", "Only if you'd like them included. Never required.")}
      </fieldset>
      <Continue pending={pending} disabled={days.length === 0} />
    </form>
  );
}

// 9 ─────────────────────────────────────────────────────────────────────────────
export interface SlotOption { startsAt: string; dayLabel: string; timeLabel: string; count: number }

export function SessionsStep({ slots, mentorName, durationMinutes, timezone }: { slots: SlotOption[]; mentorName: string; durationMinutes: number; timezone: string }) {
  const { pending, submit } = useStep();
  const days = [...new Map(slots.map((s) => [s.dayLabel, s.dayLabel])).keys()];
  const [day, setDay] = useState(days[0] ?? "");
  const [chosen, setChosen] = useState<string | null>(null);
  const pick = slots.find((s) => s.startsAt === chosen);
  if (slots.length === 0) {
    return (
      <div className="rounded-xl border border-line bg-surface p-4 text-sm text-muted">
        No open times in the next two weeks. Message {mentorName} from the Mentor tab once onboarding is done, or check back tomorrow.
      </div>
    );
  }
  return (
    <form action={() => pick && submit(() => bookWeeklySessions({ startsAt: pick.startsAt }))} className="space-y-5">
      <p className="text-sm text-muted">Pick a weekly time for your {durationMinutes}-minute call with {mentorName}. The same time repeats each week through the program. Times shown in {timezone.replace("_", " ")}.</p>
      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Day">
        {days.map((d) => (
          <button key={d} type="button" role="tab" aria-selected={d === day} onClick={() => { setDay(d); setChosen(null); }}
            className={cn("shrink-0 rounded-xl border px-3 py-2 text-xs cursor-pointer", d === day ? "border-gold/60 bg-gold-soft text-fg" : "border-line text-muted")}>
            {d}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Time">
        {slots.filter((s) => s.dayLabel === day).map((s) => (
          <button key={s.startsAt} type="button" role="radio" aria-checked={chosen === s.startsAt} onClick={() => setChosen(s.startsAt)}
            className={cn("rounded-xl border py-2.5 text-sm tabular cursor-pointer", chosen === s.startsAt ? "border-gold bg-gold text-[#0d0d0d] font-semibold" : "border-line hover:border-line-strong")}>
            {s.timeLabel}
          </button>
        ))}
      </div>
      {pick && (
        <p className="flex items-center gap-2 rounded-xl border border-line bg-surface p-3 text-sm">
          <CalendarCheck className="size-4 text-gold" /> {pick.dayLabel.split(",")[0]}s at {pick.timeLabel} · {pick.count} weekly sessions
        </p>
      )}
      <p className="text-xs text-muted">Calls happen on Zoom or Google Meet; your mentor adds the link. Sessions are never recorded. Need to reschedule later? Give 24 hours&apos; notice.</p>
      <Continue pending={pending} label="Book weekly sessions" disabled={!pick} />
    </form>
  );
}

// 10 ────────────────────────────────────────────────────────────────────────────
export function ProgramStep({ weeks, startLabel, firstSession, commitments }: { weeks: ProgramWeek[]; startLabel: string | null; firstSession: string | null; commitments: string[] }) {
  const { pending, submit } = useStep();
  return (
    <form action={() => submit(finishOnboarding, "/client")} className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        {startLabel && <div className="rounded-xl border border-line bg-surface p-3"><p className="text-[0.6rem] uppercase tracking-[0.14em] text-muted">Program starts</p><p className="mt-1 text-sm">{startLabel}</p></div>}
        {firstSession && <div className="rounded-xl border border-line bg-surface p-3"><p className="text-[0.6rem] uppercase tracking-[0.14em] text-muted">First session</p><p className="mt-1 text-sm">{firstSession}</p></div>}
      </div>
      <ol className="space-y-2">
        {weeks.map((w) => (
          <li key={w.weekNumber} className="rounded-xl border border-line bg-surface p-3">
            <p className="text-sm"><span className="mr-2 text-xs text-gold tabular">W{w.weekNumber}</span>{w.title}</p>
            <p className="mt-1 text-xs text-muted">{w.focusAreas.join(" · ")}</p>
          </li>
        ))}
      </ol>
      {commitments.length > 0 && (
        <div>
          <p className="text-xs uppercase tracking-[0.14em] text-gold">Your first commitments</p>
          <ul className="mt-2 space-y-1 text-sm">{commitments.map((c) => <li key={c} className="flex gap-2"><Check className="mt-0.5 size-3.5 text-success" />{c}</li>)}</ul>
        </div>
      )}
      <p className="text-sm text-muted">Your mentor builds your daily commitments with you in week one. Better is built daily.</p>
      <Continue pending={pending} label="Start my program" />
    </form>
  );
}
