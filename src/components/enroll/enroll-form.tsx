"use client";
import { Check, Lock, ShieldAlert } from "lucide-react";
import { useState, useSyncExternalStore, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";
import { PREFERRED_COACHES, type PreferredCoach } from "@/lib/domain/application";
import { planDetail, planHeadline, type MentorshipPlan } from "@/lib/domain/enrollment";
import { ACTIVITY_LEVELS, type ActivityLevel } from "@/lib/domain/onboarding";
import { MENTORSHIP_PRICING } from "@/lib/content/pricing";
import { cn } from "@/lib/utils";
import { submitApplication } from "@/server/enrollment-actions";

function Field({ id, label, hint, children }: { id: string; label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-card p-5 md:p-7">
      <p className="eyebrow !text-gold">Step {n}</p>
      <h2 className="display mt-2 text-xl">{title}</h2>
      <div className="mt-6 space-y-5">{children}</div>
    </section>
  );
}

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");
const noop = () => () => {};
const deviceTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Los_Angeles";

export function EnrollForm({ plans, defaultCoach = "" }: { plans: MentorshipPlan[]; defaultCoach?: PreferredCoach | "" }) {
  const [planId, setPlanId] = useState(plans[0]?.id ?? "");
  const [owner, setOwner] = useState(false);
  const [limits, setLimits] = useState(false);
  const [ack, setAck] = useState(false);
  const [terms, setTerms] = useState(false);
  const timezone = useSyncExternalStore(noop, deviceTimezone, () => "America/Los_Angeles");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    const sleep = str(fd, "sleep");
    start(async () => {
      const res = await submitApplication({
        planId,
        fullName: str(fd, "fullName"),
        email: str(fd, "email"),
        phone: str(fd, "phone"),
        timezone,
        referralSource: str(fd, "referral"),
        preferredCoach: str(fd, "preferredCoach") as PreferredCoach | "",
        personal: {
          occupation: str(fd, "occupation"),
          isBusinessOwner: owner,
          familyResponsibilities: str(fd, "family"),
          typicalDay: str(fd, "typicalDay"),
          currentPriorities: str(fd, "priorities"),
          whyNow: str(fd, "whyNow"),
          desiredOutcomes: str(fd, "outcomes"),
        },
        fitness: {
          activityLevel: str(fd, "activity") as ActivityLevel,
          trainingExperience: str(fd, "experience"),
          fitnessGoals: str(fd, "fitnessGoals"),
          equipment: str(fd, "equipment"),
          sleepHours: sleep ? Number(sleep) : null,
          nutritionHabits: str(fd, "nutrition"),
          hasLimitations: limits,
          limitationsNote: limits ? str(fd, "limitsNote") : "",
          professionalReviewAcknowledged: limits && ack,
        },
        acceptTerms: terms as true,
        website: str(fd, "website"),
      });
      if (res.ok) window.location.assign(res.url);
      else setError(res.error);
    });
  }

  const plan = plans.find((p) => p.id === planId);

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate={false}>
      <Section n={1} title="Choose how to pay">
        <p className="mb-3 text-sm text-muted">
          <span className="mr-2 inline-block rounded-full border border-gold/40 px-2.5 py-0.5 text-xs text-gold">{MENTORSHIP_PRICING.promoLabel}</span>
          Regularly <s className="text-subtle">{MENTORSHIP_PRICING.regular}</s>, now <span className="text-fg">{MENTORSHIP_PRICING.launch}</span>
        </p>
        <div role="radiogroup" aria-label="Payment option" className="grid gap-3">
          {plans.map((p) => (
            <button
              key={p.id} type="button" role="radio" aria-checked={planId === p.id} onClick={() => setPlanId(p.id)}
              className={cn("flex items-start gap-4 rounded-xl border p-4 text-left transition-colors",
                planId === p.id ? "border-gold/60 bg-gold-soft" : "border-line bg-surface hover:border-gold/30")}
            >
              <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border", planId === p.id ? "border-gold bg-gold text-bg" : "border-line")}>
                {planId === p.id && <Check className="size-3" />}
              </span>
              <span>
                <span className="block font-medium">{p.name}</span>
                <span className="mt-0.5 block text-sm text-gold">{planHeadline(p)}</span>
                <span className="mt-1 block text-xs leading-relaxed text-muted">{planDetail(p)}</span>
              </span>
            </button>
          ))}
        </div>
      </Section>

      <Section n={2} title="Your details">
        <Field id="fullName" label="Full name"><Input id="fullName" name="fullName" autoComplete="name" maxLength={120} placeholder="e.g. Jordan Rivers" required /></Field>
        <div className="grid gap-5 md:grid-cols-2">
          <Field id="email" label="Email" hint="Your account invite goes here."><Input id="email" name="email" type="email" autoComplete="email" maxLength={320} placeholder="e.g. jordan@email.com" required /></Field>
          <Field id="phone" label="Phone" hint="Optional."><Input id="phone" name="phone" type="tel" autoComplete="tel" maxLength={32} placeholder="e.g. (253) 555-0142" /></Field>
        </div>
        <p className="text-xs text-muted">Time zone: <span className="text-fg">{timezone}</span> (detected from your device)</p>
        <Field id="preferredCoach" label="Preferred coach" hint={<>Optional. Your coach is your one-to-one mentor for all eight weeks. <a href="/coaches" className="text-gold underline-offset-4 hover:underline">Meet the coaches</a></>}>
          <NativeSelect id="preferredCoach" name="preferredCoach" defaultValue={defaultCoach}>
            <option value="">No preference: match me with the best fit</option>
            {Object.entries(PREFERRED_COACHES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </NativeSelect>
        </Field>
        <Field id="referral" label="How did you hear about BUILT DAILY?" hint="Optional."><Input id="referral" name="referral" maxLength={120} placeholder="e.g. Instagram, a friend, Google" /></Field>
        {/* Honeypot: hidden from people, filled by bots. */}
        <div aria-hidden className="hidden">
          <label htmlFor="website">Website</label><input id="website" name="website" tabIndex={-1} autoComplete="off" />
        </div>
      </Section>

      <Section n={3} title="About you">
        <Field id="occupation" label="What do you do?"><Input id="occupation" name="occupation" maxLength={120} placeholder="e.g. Owner of a landscaping company with 6 employees" required /></Field>
        <label className="flex items-center gap-3 text-sm"><Checkbox checked={owner} onCheckedChange={(v) => setOwner(v === true)} aria-label="I own a business" /> I own a business</label>
        <Field id="family" label="Family responsibilities" hint="Optional. Helps plan realistic commitments."><Textarea id="family" name="family" rows={2} maxLength={1000} placeholder="e.g. Married, two kids (6 and 9). I handle school drop-off and coach my son's baseball team on Tuesdays." /></Field>
        <Field id="typicalDay" label="What does a typical weekday look like?"><Textarea id="typicalDay" name="typicalDay" rows={3} maxLength={1500} placeholder="e.g. Up at 6:30 and straight to my phone. On job sites 7 to 5, eat lunch in the truck. Home by 6, dinner with the family, then emails and TV until midnight." required /></Field>
        <Field id="priorities" label="Current priorities" hint="Optional."><Textarea id="priorities" name="priorities" rows={2} maxLength={1500} placeholder="e.g. Growing the business to $1M this year, being more present at home, getting back in shape." /></Field>
        <Field id="whyNow" label="Why mentorship, and why now?"><Textarea id="whyNow" name="whyNow" rows={3} maxLength={1500} placeholder="e.g. I turned 40, I'm 30 lbs heavier than I want to be, and I'm running on fumes. I keep starting over on my own. I need structure and someone holding me accountable." required /></Field>
        <Field id="outcomes" label="What do you want to be true in eight weeks?"><Textarea id="outcomes" name="outcomes" rows={3} maxLength={1500} placeholder="e.g. Down 10 lbs, working out 3 days a week, a morning routine I actually stick to, and my phone off at dinner every night." required /></Field>
      </Section>

      <Section n={4} title="Fitness readiness">
        <Field id="activity" label="Current activity level">
          <NativeSelect id="activity" name="activity" defaultValue="light">
            {Object.entries(ACTIVITY_LEVELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </NativeSelect>
        </Field>
        <Field id="experience" label="Training experience" hint="Optional."><Textarea id="experience" name="experience" rows={2} maxLength={1000} placeholder="e.g. Never really worked out. Tried a gym a couple of times but didn't know what to do, so I stopped going." /></Field>
        <Field id="fitnessGoals" label="Fitness goals"><Textarea id="fitnessGoals" name="fitnessGoals" rows={2} maxLength={1000} placeholder="e.g. Lose some weight, feel less tired, and learn how to work out the right way without getting hurt." required /></Field>
        <Field id="equipment" label="Equipment you can use" hint="Optional. Gym, home dumbbells, bodyweight only…"><Input id="equipment" name="equipment" maxLength={500} placeholder="e.g. No gym yet. A pair of light dumbbells at home." /></Field>
        <Field id="sleep" label="Average sleep (hours per night)" hint="Optional."><Input id="sleep" name="sleep" type="number" min={3} max={12} step={0.5} inputMode="decimal" className="w-32" placeholder="e.g. 6.5" /></Field>
        <Field id="nutrition" label="General eating habits" hint="Optional. No calorie counts needed."><Textarea id="nutrition" name="nutrition" rows={2} maxLength={1000} placeholder="e.g. Skip breakfast, fast food for lunch most days, big dinner, snack at night. 2 to 3 energy drinks a day." /></Field>
        <label className="flex items-start gap-3 text-sm">
          <Checkbox checked={limits} onCheckedChange={(v) => setLimits(v === true)} aria-label="I have an injury or condition" className="mt-0.5" />
          I have an injury, health condition or limitation that could affect training.
        </label>
        {limits && (
          <div className="space-y-4 rounded-xl border border-warning/30 bg-warning/5 p-4">
            <p className="flex gap-2 text-xs leading-relaxed text-muted"><ShieldAlert className="size-4 shrink-0 text-warning" />
              BUILT DAILY is non-clinical coaching. Please get clearance from a qualified medical professional before changing your training.</p>
            <Field id="limitsNote" label="Briefly, what should your mentor know?" hint="Share only what you're comfortable with."><Textarea id="limitsNote" name="limitsNote" rows={2} maxLength={1000} placeholder="e.g. My lower back gets sore if I lift something heavy. My doctor said exercise is fine." /></Field>
            <label className="flex items-start gap-3 text-sm">
              <Checkbox checked={ack} onCheckedChange={(v) => setAck(v === true)} aria-label="I'll check with a qualified professional" className="mt-0.5" />
              I&apos;ll check with a qualified professional before starting new training.
            </label>
          </div>
        )}
      </Section>

      <Section n={5} title="Confirm and pay">
        <label className="flex items-start gap-3 text-sm leading-relaxed">
          <Checkbox checked={terms} onCheckedChange={(v) => setTerms(v === true)} aria-label="Accept terms" className="mt-0.5" />
          <span>I understand BUILT DAILY is non-clinical coaching and personal development, not therapy, medical treatment or an emergency service, and I agree to the <a href="/terms" target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()} className="text-fg underline underline-offset-4">Terms of Service</a> (including the <a href="/terms#refunds" target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()} className="text-fg underline underline-offset-4">refund terms</a>), the <a href="/privacy" target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()} className="text-fg underline underline-offset-4">Privacy Policy</a> and the <a href="/consumer-health-data" target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()} className="text-fg underline underline-offset-4">Consumer Health Data Privacy Policy</a>. In a crisis I&apos;ll call or text 988, or call 911.</span>
        </label>
        {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">{error}</p>}
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending || !planId || !terms}>
          <Lock /> {pending ? "Saving…" : "Continue to secure payment"}
        </Button>
        {plan && <p className="text-center text-sm text-gold">{plan.name}: {planHeadline(plan)}</p>}
        <p className="text-center text-xs text-muted">Have a discount code? Enter it on the payment page and you&apos;ll see the new price before you pay.</p>
        <p className="text-center text-xs text-muted">Prices are before sales tax. If tax applies where you live, Stripe shows it before you pay.</p>
        <p className="text-center text-xs text-muted">Payment is handled by Stripe. We never see or store your card details.</p>
      </Section>
    </form>
  );
}
