"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireClient } from "@/lib/auth/viewer";
import { getBodyStore } from "@/lib/body/store";
import { getNow } from "@/lib/config/env";
import { parseBodyStats } from "@/lib/domain/body";
import { toDateKey } from "@/lib/domain/dates";
import { REQUIRED_BY_STEP, type AgreementDoc } from "@/lib/domain/agreements";
import { canOpenStep, sessionSlots, type OnboardingStepKey } from "@/lib/domain/onboarding";
import type { GoalCategory } from "@/lib/domain/types";
import { getRepository } from "@/lib/repo";
import { failure, refreshClient, UserFacingError, type ActionResult } from "./shared";

/**
 * Client onboarding. Every action acts on the signed-in client's own record only (no client id is
 * accepted from the browser), enforces step order, and never touches a completed onboarding.
 * Answers are never logged; audit entries carry the step name only.
 */
async function stepGuard(step: OnboardingStepKey) {
  const viewer = await requireClient();
  const repo = await getRepository();
  const o = await repo.getOnboarding(viewer.id);
  if (!o || o.completedAt) throw new UserFacingError("Onboarding is already complete.");
  if (!canOpenStep(o, step)) throw new UserFacingError("Finish the earlier steps first.");
  return { viewer, repo, o };
}

async function done(viewerId: string, step: OnboardingStepKey, repo: Awaited<ReturnType<typeof getRepository>>) {
  await repo.writeAudit({ actorId: viewerId, action: `onboarding.${step}`, entityType: "client_onboarding", entityId: viewerId, clientId: viewerId });
  revalidatePath("/onboarding");
  refreshClient(viewerId);
}

const line = (max: number, msg?: string) => z.string().trim().min(1, msg ?? "Please answer this question.").max(max);
const optional = (max: number) => z.string().trim().max(max).default("");

// 1 ─ Account ---------------------------------------------------------------
export async function confirmAccount(): Promise<ActionResult> {
  try {
    const { viewer, repo } = await stepGuard("account");
    await repo.saveOnboardingStep(viewer.id, "account");
    await done(viewer.id, "account", repo);
    return { ok: true };
  } catch (e) {
    return failure(e, "onboarding");
  }
}

// 2–4 ─ Agreement, privacy, scope & communication -----------------------------
const agreementSchema = z.object({ step: z.enum(["agreement", "privacy", "scope"]), accepted: z.literal(true, "Please confirm to continue.") });

export async function acceptAgreements(input: z.input<typeof agreementSchema>): Promise<ActionResult> {
  try {
    const v = agreementSchema.parse(input);
    const { viewer, repo } = await stepGuard(v.step);
    const docs: readonly AgreementDoc[] = REQUIRED_BY_STEP[v.step];
    for (const doc of docs) {
      await repo.recordConsent({ userId: viewer.id, type: doc.type, version: doc.version, granted: true, source: "onboarding" });
    }
    // AI-assisted planning is part of the agreement: accepting it turns AI drafts on for this client.
    if (docs.some((d) => d.type === "ai_processing")) await repo.updateClientPreferences(viewer.id, { aiProcessingEnabled: true });
    await repo.saveOnboardingStep(viewer.id, v.step);
    await done(viewer.id, v.step, repo);
    return { ok: true };
  } catch (e) {
    return failure(e, "onboarding");
  }
}

// 5 ─ About you -----------------------------------------------------------------
const personalSchema = z.object({
  occupation: line(120, "Tell us what you do."),
  isBusinessOwner: z.boolean(),
  familyResponsibilities: optional(1000),
  typicalDay: line(1500, "Describe a typical day."),
  currentPriorities: optional(1500),
  whyNow: line(1500, "Tell us why you're looking for mentorship now."),
  desiredOutcomes: line(1500, "Tell us what you want from the eight weeks."),
  anchors: z.object({
    wakeTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable(), bedTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable(),
    workStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable(), workEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable(),
  }).optional(),
});
export type PersonalInput = z.input<typeof personalSchema>;

export async function savePersonal(input: PersonalInput): Promise<ActionResult> {
  try {
    const { anchors, ...personal } = personalSchema.parse(input);
    const { viewer, repo } = await stepGuard("personal");
    await repo.updateClientPreferences(viewer.id, { occupation: personal.occupation, isBusinessOwner: personal.isBusinessOwner });
    await repo.saveOnboardingStep(viewer.id, "personal", { personal, ...(anchors ? { anchors } : {}) });
    await done(viewer.id, "personal", repo);
    return { ok: true };
  } catch (e) {
    return failure(e, "onboarding");
  }
}

// 6 ─ Fitness readiness -----------------------------------------------------------
const fitnessSchema = z.object({
  activityLevel: z.enum(["minimal", "light", "moderate", "active"]),
  trainingExperience: optional(1000),
  fitnessGoals: line(1000, "Share at least one fitness goal."),
  equipment: optional(500),
  sleepHours: z.number().min(3).max(12).nullable(),
  nutritionHabits: optional(1000),
  hasLimitations: z.boolean(),
  limitationsNote: optional(1000),
  professionalReviewAcknowledged: z.boolean(),
  body: z.object({ birthDate: z.string(), heightFt: z.string(), heightIn: z.string(), weightLb: z.string(), skipWeight: z.boolean() }),
}).refine((f) => !f.hasLimitations || f.professionalReviewAcknowledged, { message: "Please confirm you'll check with a qualified professional." });
export type FitnessInput = z.input<typeof fitnessSchema>;

export async function saveFitness(input: FitnessInput): Promise<ActionResult> {
  try {
    const { professionalReviewAcknowledged: _ack, body, ...fitness } = fitnessSchema.parse(input);
    void _ack;
    const { viewer, repo } = await stepGuard("fitness");
    // Age and height are required here; weight unless the client chooses not to share it.
    const today = toDateKey(getNow(), viewer.profile.timezone);
    if (!body.birthDate) throw new UserFacingError("Enter your date of birth.");
    if (!body.heightFt) throw new UserFacingError("Enter your height.");
    if (!body.skipWeight && !body.weightLb) throw new UserFacingError("Enter your current weight, or tick \"I'd rather not share my weight\".");
    const stats = parseBodyStats({ ...body, weightLb: body.skipWeight ? "" : body.weightLb }, today);
    const store = await getBodyStore();
    await store.saveStats(viewer.id, { birthDate: stats.birthDate, heightIn: stats.heightIn });
    if (stats.weightLb !== null) await store.logWeight(viewer.id, today, stats.weightLb);
    await repo.saveOnboardingStep(viewer.id, "fitness", { fitness });
    await done(viewer.id, "fitness", repo);
    return { ok: true };
  } catch (e) {
    return failure(e, "onboarding");
  }
}

// 7 ─ Baseline goals ----------------------------------------------------------------
const CATEGORY: Record<"mind" | "body" | "purpose", GoalCategory> = { mind: "mindset", body: "fitness", purpose: "career" };
const goalsSchema = z.object({
  goals: z.array(z.object({ pillar: z.enum(["mind", "body", "purpose"]), title: z.string().trim().min(2, "Give each goal a title.").max(160), why: optional(500) }))
    .min(1, "Add at least one goal.").max(3, "Start with up to three goals."),
});
export type BaselineGoalsInput = z.input<typeof goalsSchema>;

export async function saveBaselineGoals(input: BaselineGoalsInput): Promise<ActionResult> {
  try {
    const { goals } = goalsSchema.parse(input);
    const { viewer, repo, o } = await stepGuard("goals");
    if (!o.steps.goals) {
      const purposeIsBusiness = o.responses.personal?.isBusinessOwner ?? false;
      for (const [i, g] of goals.entries()) {
        await repo.createGoal({
          clientId: viewer.id, createdBy: viewer.id, pillar: g.pillar,
          category: g.pillar === "purpose" && purposeIsBusiness ? "business" : CATEGORY[g.pillar],
          title: g.title, why: g.why || null, measurableOutcome: null, targetDate: null, progressPct: 0, status: "active", isPrimary: i === 0,
        });
      }
    }
    await repo.saveOnboardingStep(viewer.id, "goals");
    await done(viewer.id, "goals", repo);
    return { ok: true };
  } catch (e) {
    return failure(e, "onboarding");
  }
}

// 8 ─ Training schedule & preferences ------------------------------------------------
const trainingSchema = z.object({
  days: z.array(z.number().int().min(0).max(6)).min(1, "Pick at least one training day.").max(7),
  timeOfDay: z.enum(["early", "morning", "midday", "evening"]),
  minutesPerSession: z.number().int().min(10).max(180),
  nutritionFeaturesEnabled: z.boolean(),
  weightFeaturesEnabled: z.boolean(),
  faithCommitmentsEnabled: z.boolean(),
});
export type TrainingInput = z.input<typeof trainingSchema>;

export async function saveTraining(input: TrainingInput): Promise<ActionResult> {
  try {
    const v = trainingSchema.parse(input);
    const { viewer, repo } = await stepGuard("training");
    await repo.updateClientPreferences(viewer.id, {
      nutritionFeaturesEnabled: v.nutritionFeaturesEnabled,
      weightFeaturesEnabled: v.weightFeaturesEnabled,
      faithCommitmentsEnabled: v.faithCommitmentsEnabled,
    });
    const days = [...new Set(v.days)].sort();
    await repo.saveOnboardingStep(viewer.id, "training", { training: { days, timeOfDay: v.timeOfDay, minutesPerSession: v.minutesPerSession } });
    await done(viewer.id, "training", repo);
    return { ok: true };
  } catch (e) {
    return failure(e, "onboarding");
  }
}

// 9 ─ Weekly sessions --------------------------------------------------------------------
const bookSchema = z.object({ startsAt: z.iso.datetime() });

export async function bookWeeklySessions(input: z.input<typeof bookSchema>): Promise<ActionResult> {
  try {
    const { startsAt } = bookSchema.parse(input);
    const { viewer, repo, o } = await stepGuard("sessions");
    if (o.steps.sessions) throw new UserFacingError("Your sessions are already booked.");
    const now = getNow();
    const [ctx, [data]] = await Promise.all([
      repo.getBookingContext(viewer.id, now, new Date(now.getTime() + 90 * 86_400_000)),
      repo.loadClients([viewer.id], { includePrivateNotes: false, includePayments: false }),
    ]);
    if (!ctx.window) throw new UserFacingError("Your mentor hasn't been assigned yet. We'll be in touch.");
    const slot = sessionSlots({ window: ctx.window, busy: ctx.busy, now, programEnd: data?.enrollment?.endDate ?? null })
      .find((s) => new Date(s.startsAt).getTime() === new Date(startsAt).getTime());
    if (!slot) throw new UserFacingError("That time is no longer available. Pick another.");
    await repo.bookOnboardingSessions(viewer.id, slot.series);
    await repo.saveOnboardingStep(viewer.id, "sessions", { sessions: { firstStartsAt: slot.startsAt, count: slot.series.length } });
    await done(viewer.id, "sessions", repo);
    return { ok: true, message: `${slot.series.length} weekly sessions booked` };
  } catch (e) {
    return failure(e, "onboarding");
  }
}

// 10 ─ Review program & begin -------------------------------------------------------------
export async function finishOnboarding(): Promise<ActionResult> {
  try {
    const { viewer, repo } = await stepGuard("program");
    await repo.completeOnboarding(viewer.id);
    await done(viewer.id, "program", repo);
    return { ok: true, message: "Welcome to BUILT DAILY" };
  } catch (e) {
    return failure(e, "onboarding");
  }
}
