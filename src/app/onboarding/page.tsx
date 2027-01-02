import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  AccountStep,
  AgreementStep,
  FitnessStep,
  GoalsStep,
  PersonalStep,
  ProgramStep,
  SessionsStep,
  TrainingStep,
  type SlotOption,
} from "@/components/onboarding/steps";
import { ProgressBar } from "@/components/ui/progress";
import { requireClient } from "@/lib/auth/viewer";
import { getNow } from "@/lib/config/env";
import { REQUIRED_BY_STEP } from "@/lib/domain/agreements";
import { formatDateKey, formatTime } from "@/lib/domain/dates";
import { ONBOARDING_STEPS, onboardingProgress, sessionSlots } from "@/lib/domain/onboarding";
import { getRepository } from "@/lib/repo";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Welcome", robots: { index: false } };

export default async function OnboardingPage() {
  const viewer = await requireClient();
  const repo = await getRepository();
  const [data] = await repo.loadClients([viewer.id], { includePrivateNotes: false, includePayments: false });
  const o = data?.onboarding;
  if (!data || !o || o.completedAt) redirect("/client");

  const now = getNow();
  const tz = data.profile.timezone;
  const progress = onboardingProgress(o);
  const step = progress.next ?? "program";
  const index = ONBOARDING_STEPS.findIndex((s) => s.key === step);
  const meta = ONBOARDING_STEPS[index]!;
  const mentor = data.mentorId ? await repo.getProfile(data.mentorId) : null;
  const mentorName = mentor?.preferredName ?? mentor?.fullName.split(" ")[0] ?? "your mentor";
  const firstName = data.profile.preferredName ?? data.profile.fullName.split(" ")[0];

  let body: React.ReactNode;
  switch (step) {
    case "account":
      body = <AccountStep email={data.profile.email} timezone={tz} />;
      break;
    case "agreement":
    case "privacy":
    case "scope":
      body = <AgreementStep step={step} docs={[...REQUIRED_BY_STEP[step]]} />;
      break;
    case "personal":
      body = <PersonalStep defaults={{ occupation: data.clientProfile.occupation, isBusinessOwner: data.clientProfile.isBusinessOwner }} saved={o.responses.personal} anchors={o.responses.anchors} />;
      break;
    case "fitness":
      body = <FitnessStep saved={o.responses.fitness} />;
      break;
    case "goals":
      body = <GoalsStep />;
      break;
    case "training":
      body = <TrainingStep defaults={{ nutrition: data.clientProfile.nutritionFeaturesEnabled, weight: data.clientProfile.weightFeaturesEnabled, faith: data.clientProfile.faithCommitmentsEnabled }} />;
      break;
    case "sessions": {
      const ctx = await repo.getBookingContext(viewer.id, now, new Date(now.getTime() + 90 * 86_400_000));
      const slots: SlotOption[] = ctx.window
        ? sessionSlots({ window: ctx.window, busy: ctx.busy, now, programEnd: data.enrollment?.endDate ?? null }).map((s) => ({
            startsAt: s.startsAt,
            dayLabel: new Date(s.startsAt).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: tz }),
            timeLabel: formatTime(s.startsAt, tz),
            count: s.series.length,
          }))
        : [];
      body = <SessionsStep slots={slots} mentorName={mentorName} durationMinutes={ctx.window?.sessionDurationMinutes ?? 45} timezone={tz} />;
      break;
    }
    case "program": {
      const first = o.responses.sessions?.firstStartsAt;
      body = (
        <ProgramStep
          weeks={data.programWeeks}
          startLabel={data.enrollment ? formatDateKey(data.enrollment.startDate, { weekday: "long", month: "long", day: "numeric" }) : null}
          firstSession={first ? `${new Date(first).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: tz })} · ${formatTime(first, tz)}` : null}
          commitments={data.habits.filter((h) => h.isActive).map((h) => h.title)}
        />
      );
      break;
    }
  }

  return (
    <div className="animate-fade-up">
      <p className="text-xs uppercase tracking-[0.2em] text-gold">Welcome, {firstName}</p>
      <div className="mt-3 flex items-center gap-3">
        <ProgressBar value={(index / ONBOARDING_STEPS.length) * 100} label="Onboarding progress" />
        <span className="tabular shrink-0 text-xs text-muted">Step {index + 1} of {ONBOARDING_STEPS.length}</span>
      </div>
      <ol className="mt-3 hidden gap-1 md:flex" aria-label="Onboarding steps">
        {ONBOARDING_STEPS.map((s, i) => (
          <li key={s.key} className={cn("h-1 flex-1 rounded-full", i < index ? "bg-gold" : i === index ? "bg-gold/50" : "bg-elevated")} title={s.title} aria-current={i === index ? "step" : undefined}>
            <span className="sr-only">{s.title}{i < index ? " (done)" : ""}</span>
          </li>
        ))}
      </ol>
      <h1 className="display mt-6 text-2xl">{meta.title}</h1>
      <p className="mt-1 text-sm text-muted">{meta.blurb}</p>
      <div className="mt-6">{body}</div>
    </div>
  );
}
