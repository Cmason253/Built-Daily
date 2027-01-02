import { CheckCircle2, Circle, ClipboardCheck, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress";
import { ALL_AGREEMENTS, hasConsent, type ConsentRecord } from "@/lib/domain/agreements";
import { formatTime } from "@/lib/domain/dates";
import { ACTIVITY_LEVELS, ONBOARDING_STEPS, onboardingProgress, TRAINING_TIMES, type ClientOnboarding, type IntakeSection, type OnboardingResponses } from "@/lib/domain/onboarding";
import { formatHhmm } from "@/lib/domain/routine";
import { IntakeEditButton } from "./intake-edit";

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

/** Section heading with an Edit button and, when a mentor changed it, who and when. */
function SectionHead({ title, note, section, clientId, responses, canEdit, empty }: { title: string; note?: string; section: IntakeSection; clientId: string; responses: OnboardingResponses; canEdit: boolean; empty?: boolean }) {
  const edit = responses.mentorEdits?.[section];
  return (
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs text-gold">{title}{note && <span className="text-subtle"> {note}</span>}
        {edit && <span className="ml-1.5 text-[0.65rem] text-subtle" data-testid={`intake-edited-${section}`}>· Updated by {edit.by} {new Date(edit.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>}
      </p>
      {canEdit && <IntakeEditButton clientId={clientId} section={section} responses={responses} label={empty ? "Add" : "Edit"} />}
    </div>
  );
}

const t12 = (v: string | null | undefined) => (v ? formatHhmm(v) : null);

/** Mentor view of onboarding progress, intake answers and recorded consents. Coaches can fill in or fix answers. */
export function IntakeCard({ onboarding, consents, timezone, clientId, canEdit = false }: { onboarding: ClientOnboarding | null | undefined; consents: ConsentRecord[]; timezone: string; clientId: string; canEdit?: boolean }) {
  if (!onboarding) {
    return (
      <Card>
        <CardHeader><CardTitle>Intake</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <EmptyState icon={ClipboardCheck} title="No onboarding record" description="Enrolled before onboarding was available, or added by an administrator. You can fill in their details here." />
          {canEdit && (["anchors", "personal", "fitness", "training"] as const).map((s) => (
            <SectionHead key={s} title={{ anchors: "Daily schedule", personal: "About", fitness: "Fitness", training: "Training schedule" }[s]} section={s} clientId={clientId} responses={{}} canEdit empty />
          ))}
        </CardContent>
      </Card>
    );
  }
  const p = onboardingProgress(onboarding);
  const r = onboarding.responses;
  const { personal, fitness, training, sessions, anchors } = r;
  const head = (title: string, section: IntakeSection, empty: boolean, note?: string) => <SectionHead title={title} note={note} section={section} clientId={clientId} responses={r} canEdit={canEdit} empty={empty} />;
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

        {(anchors || canEdit) && (
          <dl className="space-y-3" data-testid="intake-anchors">
            {head("Daily schedule", "anchors", !anchors)}
            {anchors ? (
              <div className="grid grid-cols-2 gap-3">
                <Row label="Wakes up" value={t12(anchors.wakeTime)} />
                <Row label="Bed" value={t12(anchors.bedTime)} />
                <Row label="Work" value={anchors.workStart || anchors.workEnd ? `${t12(anchors.workStart) ?? "?"} – ${t12(anchors.workEnd) ?? "?"}` : null} />
              </div>
            ) : <p className="text-xs text-subtle">Not set. Add wake-up, bedtime and work hours so AI drafts fit their real day.</p>}
          </dl>
        )}

        {(personal || canEdit) && (
          <dl className="space-y-3">
            {head("About", "personal", !personal)}
            {personal && <>
            <Row label="Occupation" value={personal.occupation ? `${personal.occupation}${personal.isBusinessOwner ? " · business owner" : ""}` : null} />
            <Row label="Family" value={personal.familyResponsibilities} />
            <Row label="Typical day" value={personal.typicalDay} />
            <Row label="Priorities" value={personal.currentPriorities} />
            <Row label="Why now" value={personal.whyNow} />
            <Row label="Desired outcomes" value={personal.desiredOutcomes} />
            </>}
          </dl>
        )}

        {(fitness || canEdit) && (
          <dl className="space-y-3">
            {head("Fitness readiness", "fitness", !fitness, "(self-reported)")}
            {fitness && <>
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
            </>}
          </dl>
        )}

        {(training || sessions || canEdit) && (
          <dl className="space-y-3">
            {head("Training schedule", "training", !training)}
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
                  <span className="tabular text-muted">{ok ? `Accepted · ${rec!.documentVersion}` : t === "ai_processing" ? "Not accepted yet" : "Not yet"}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
