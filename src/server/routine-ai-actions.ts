"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { anthropicRoutineClient, buildRoutinePrompt, RoutineAiError, routineAiUnavailableReason, toDraftItems } from "@/lib/ai/routine-generator";
import { env } from "@/lib/config/env";
import { addDays } from "@/lib/domain/dates";
import type { RoutineItem } from "@/lib/domain/routine-builder";
import { rateLimit } from "@/lib/security/rate-limit";
import { getRoutineStore } from "@/lib/routines/store";
import { coachGuard, failure, UserFacingError } from "./shared";

/**
 * Drafts a full week with AI. The result replaces the mentor's working draft (labelled "AI draft")
 * and is never published automatically.
 */
export async function generateRoutineDraft(input: { clientId: string; instructions: string }): Promise<{ ok: true; items: RoutineItem[] } | { ok: false; error: string }> {
  try {
    const v = z.object({ clientId: z.uuid(), instructions: z.string().trim().max(1000) }).parse(input);
    const { viewer, repo, today, profile } = await coachGuard(v.clientId);
    const [data] = await repo.loadClients([v.clientId], { includePrivateNotes: false, includePayments: false });
    if (!data) throw new UserFacingError("Client not found.");
    const reason = routineAiUnavailableReason(!!env.ANTHROPIC_API_KEY, data.clientProfile.aiProcessingEnabled, profile.fullName.split(" ")[0]);
    if (reason) throw new UserFacingError(reason);
    if (!rateLimit(`routine-ai:${viewer.id}`, 20, 60 * 60 * 1000).ok) throw new UserFacingError("That's a lot of AI drafts this hour. Try again later.");

    const onboarding = await repo.getOnboarding(v.clientId);
    const prompt = buildRoutinePrompt({ onboarding: onboarding?.responses ?? null, goals: data.goals, instructions: v.instructions });
    const out = await anthropicRoutineClient(env.ANTHROPIC_API_KEY!).draft(prompt);
    const items = toDraftItems(out, randomUUID);
    if (!items.length) throw new UserFacingError("The AI didn't return a usable routine. Try again or add more detail.");

    const store = await getRoutineStore();
    const cur = await store.getDraft(v.clientId);
    await store.saveDraft(viewer.id, {
      clientId: v.clientId, items, effectiveFrom: cur?.effectiveFrom && cur.effectiveFrom >= today ? cur.effectiveFrom : addDays(today, 1),
      source: "ai", templateName: null, aiInstructions: v.instructions || null,
    });
    await repo.writeAudit({ actorId: viewer.id, action: "routine.ai_draft", entityType: "client", entityId: v.clientId, clientId: v.clientId });
    revalidatePath("/mentor/routines");
    return { ok: true, items };
  } catch (e) {
    if (e instanceof RoutineAiError) return { ok: false, error: e.message };
    const r = failure(e, "routine ai");
    return r.ok ? { ok: false, error: "Something went wrong." } : r;
  }
}
