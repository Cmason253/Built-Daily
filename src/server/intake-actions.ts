"use server";

import { z } from "zod";
import { getNow } from "@/lib/config/env";
import type { FitnessAnswers, OnboardingResponses, PersonalAnswers, TrainingAnswers } from "@/lib/domain/onboarding";
import { coachGuard, failure, refreshClient, type ActionResult } from "./shared";

/**
 * Mentor fills in or corrects a client's intake answers (for example a missed wake-up time or their
 * equipment). Each save marks the section "updated by mentor". Answers are never logged; the audit
 * entry carries the section name only. AI routine drafts read these on the next draft.
 */
const text = (max: number) => z.string().trim().max(max).default("");
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 05:30.").nullable().default(null);

const schema = z.discriminatedUnion("section", [
  z.object({ section: z.literal("personal"), clientId: z.uuid(), data: z.object({
    occupation: text(120), isBusinessOwner: z.boolean().default(false), familyResponsibilities: text(1000), typicalDay: text(1500),
    currentPriorities: text(1500), whyNow: text(1500), desiredOutcomes: text(1500),
  }) }),
  z.object({ section: z.literal("fitness"), clientId: z.uuid(), data: z.object({
    activityLevel: z.enum(["minimal", "light", "moderate", "active"]), trainingExperience: text(500), fitnessGoals: text(1000),
    equipment: text(500), sleepHours: z.number().min(3).max(12).nullable().default(null), nutritionHabits: text(1000),
    hasLimitations: z.boolean().default(false), limitationsNote: text(1000),
  }) }),
  z.object({ section: z.literal("training"), clientId: z.uuid(), data: z.object({
    days: z.array(z.number().int().min(0).max(6)).min(1, "Pick at least one training day.").max(7),
    timeOfDay: z.enum(["early", "morning", "midday", "evening"]), minutesPerSession: z.number().int().min(10).max(180),
  }) }),
  z.object({ section: z.literal("anchors"), clientId: z.uuid(), data: z.object({ wakeTime: hhmm, bedTime: hhmm, workStart: hhmm, workEnd: hhmm }) }),
]);
export type IntakeEditInput = z.input<typeof schema>;

const LABEL = { personal: "About them", fitness: "Fitness", training: "Training schedule", anchors: "Daily schedule" } as const;

export async function saveIntakeSection(input: IntakeEditInput): Promise<ActionResult> {
  try {
    const v = schema.parse(input);
    const { viewer, repo } = await coachGuard(v.clientId);
    const current = (await repo.getOnboarding(v.clientId))?.responses ?? {};
    const edits = { ...(current.mentorEdits ?? {}), [v.section]: { at: getNow().toISOString(), by: viewer.profile.preferredName ?? viewer.profile.fullName } };
    const patch: OnboardingResponses = { mentorEdits: edits };
    if (v.section === "personal") patch.personal = v.data satisfies PersonalAnswers;
    else if (v.section === "fitness") patch.fitness = v.data satisfies FitnessAnswers;
    else if (v.section === "training") patch.training = { ...v.data, days: [...new Set(v.data.days)].sort() } satisfies TrainingAnswers;
    else patch.anchors = v.data;
    await repo.updateIntake(v.clientId, patch);
    await repo.writeAudit({ actorId: viewer.id, action: `intake.update_${v.section}`, entityType: "client_onboarding", entityId: v.clientId, clientId: v.clientId });
    refreshClient(v.clientId);
    return { ok: true, message: `${LABEL[v.section]} saved. AI drafts will use it.` };
  } catch (e) {
    return failure(e, "intake");
  }
}
