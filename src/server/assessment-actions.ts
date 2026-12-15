"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AccessDeniedError } from "@/lib/dal/access";
import { isAssessmentOpen } from "@/lib/domain/assessments";
import { ASSESSMENT_AREAS, type AssessmentArea } from "@/lib/domain/types";
import { failure, refreshClient, UserFacingError, viewGuard, type ActionResult } from "./shared";
import { notifyClientActivity } from "./notify-events";

const rating = z.number().int().min(1, "Rate every area from 1 to 10.").max(10, "Rate every area from 1 to 10.");
const schema = z.object({
  clientId: z.uuid(),
  assessmentId: z.uuid(),
  scores: z.object(Object.fromEntries(ASSESSMENT_AREAS.map((a) => [a.key, rating])) as Record<AssessmentArea, typeof rating>),
});
export type AssessmentInput = z.input<typeof schema>;

/**
 * Submit a non-clinical self-assessment. The client (when it's open) or their coach (any time,
 * e.g. together on a call). Ratings are never logged; the audit entry records only that it happened.
 */
export async function submitAssessment(input: AssessmentInput): Promise<ActionResult> {
  try {
    const v = schema.parse(input);
    const { viewer, repo, isCoach, today } = await viewGuard(v.clientId);
    const a = await repo.getAssessment(v.assessmentId);
    if (!a || a.clientId !== v.clientId) throw new AccessDeniedError();
    if (a.completedAt) throw new UserFacingError("This self-assessment has already been submitted.");
    if (!isCoach && !isAssessmentOpen(a, today)) throw new UserFacingError("This self-assessment isn't open yet.");
    await repo.submitAssessment(a.id, v.scores);
    await repo.writeAudit({ actorId: viewer.id, action: "assessment.submit", entityType: "client_assessment", entityId: a.id, clientId: v.clientId });
    if (!isCoach) {
      const mentorId = await repo.getMentorIdForClient(v.clientId);
      if (mentorId) notifyClientActivity(mentorId, v.clientId, viewer.profile.fullName, "assessment");
    }
    refreshClient(v.clientId);
    revalidatePath("/client/progress");
    return { ok: true, message: "Self-assessment saved" };
  } catch (e) {
    return failure(e, "assessment");
  }
}
