import { CheckCircle2, Circle, ClipboardCheck, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress";
import { ALL_AGREEMENTS, hasConsent, type ConsentRecord } from "@/lib/domain/agreements";
import { formatTime } from "@/lib/domain/dates";
import { ACTIVITY_LEVELS, ONBOARDING_STEPS, onboardingProgress, TRAINING_TIMES, type ClientOnboarding } from "@/lib/domain/onboarding";

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <div>
      <dt className="text-[0.6rem] uppercase tracking-[0.14em] text-muted">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-line text-sm">{value}</dd>
    </div>
  );
}

/** Mentor view of onboarding progress, intake answers and recorded consents. */
export function IntakeCard({ onboarding, consents, timezone }: { onboarding: ClientOnboarding | null | undefined; consents: ConsentRecord[]; timezone: string }) {
  if (!onboarding) {
    return (
      <Card>
        <CardHeader><CardTitle>Intake</CardTitle></CardHeader>
        <CardContent><EmptyState icon={ClipboardCheck} title="No onboarding record" description="Enrolled before onboarding was available, or added by an administrator." /></CardContent>
      </Card>
    );
  }
  const p = onboardingProgress(onboarding);
  const { personal, fitness, training, sessions } = onboarding.responses;
  const consentTypes = ["coaching_agreement", "privacy_policy", "coaching_scope", "communication_boundaries", "ai_processing"] as const;

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Intake</CardTitle>
          <CardDescription>{onboarding.completedAt ? "Onboarding complete" : `Onboarding · ${p.done}/${p.total} steps`}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {!onboarding.completedAt && (
          <div>
            <ProgressBar value={p.pct} label="Onboarding progress" />
            <ol className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
              {ONBOARDING_STEPS.map((s) => (
                <li key={s.key} className={onboarding.steps[s.key] ? "text-fg" : "text-subtle"}>
                  <span className="inline-flex items-center gap-1.5">
                    {onboarding.steps[s.key] ? <CheckCircle2 className="size-3 text-success" /> : <Circle className="size-3" />}
                    {s.title}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}

        {personal && (
          <dl className="space-y-3">
            <p className="text-xs text-gold">About</p>
            <Row label="Occupation" value={`${personal.occupation}${personal.isBusinessOwner ? " · business owner" : ""}`} />
            <Row label="Family" value={personal.familyResponsibilities} />
            <Row label="Typical day" value={personal.typicalDay} />
            <Row label="Why now" value={personal.whyNow} />
            <Row label="Desired outcomes" value={personal.desiredOutcomes} />
          </dl>
        )}

        {fitness && (
          <dl className="space-y-3">
            <p className="text-xs text-gold">Fitness readiness <span className="text-subtle">(self-reported)</span></p>
            <Row label="Activity" value={ACTIVITY_LEVELS[fitness.activityLevel]} />
            <Row label="Experience" value={fitness.trainingExperience} />
            <Row label="Fitness goals" value={fitness.fitnessGoals} />
            <Row label="Equipment" value={fitness.equipment} />
            <Row label="Sleep" value={fitness.sleepHours ? `${fitness.sleepHours} h/night` : null} />
            {fitness.hasLimitations && (
              <div className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
                Reported limitations — confirm they have checked with a qualified professional before changing training.
                {fitness.limitationsNote && <p className="mt-1 text-fg">{fitness.limitationsNote}</p>}
              </div>
            )}
          </dl>
        )}

        {(training || sessions) && (
          <dl className="space-y-3">
            <p className="text-xs text-gold">Schedule</p>
            {training && <Row label="Training" value={`${training.days.map((d) => DAY[d]).join(" · ")} · ${TRAINING_TIMES[training.timeOfDay].toLowerCase()} · ${training.minutesPerSession} min`} />}
            {sessions && (
              <Row label="Weekly session" value={`${new Date(sessions.firstStartsAt).toLocaleDateString("en-US", { weekday: "long", timeZone: timezone })}s at ${formatTime(sessions.firstStartsAt, timezone)} · ${sessions.count} booked`} />
            )}
          </dl>
        )}

        <div>
          <p className="mb-2 flex items-center gap-1.5 text-xs text-gold"><ShieldCheck className="size-3.5" /> Consents</p>
          <ul className="space-y-1 text-xs">
            {consentTypes.map((t) => {
              const ok = hasConsent(consents, t);
              const rec = consents.filter((c) => c.consentType === t).sort((a, b) => b.grantedAt.localeCompare(a.grantedAt))[0];
              return (
                <li key={t} className="flex items-center justify-between gap-2">
                  <span className={ok ? "text-fg" : "text-subtle"}>{ALL_AGREEMENTS[t]!.title}</span>
                  <span className="tabular text-muted">{ok ? `Accepted · ${rec!.documentVersion}` : t === "ai_processing" ? "Not given (optional)" : "Not yet"}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
