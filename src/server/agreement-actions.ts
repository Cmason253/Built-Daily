"use server";

import { revalidatePath } from "next/cache";
import { requireClient } from "@/lib/auth/viewer";
import { AI_PROCESSING } from "@/lib/domain/agreements";
import { getRepository } from "@/lib/repo";
import { failure, type ActionResult } from "./shared";

/** A client who joined before AI-assisted planning was part of the agreement accepts it. */
export async function acceptAiPlanning(): Promise<ActionResult> {
  try {
    const viewer = await requireClient();
    const repo = await getRepository();
    await repo.recordConsent({ userId: viewer.id, type: "ai_processing", version: AI_PROCESSING.version, granted: true, source: "app" });
    await repo.updateClientPreferences(viewer.id, { aiProcessingEnabled: true });
    await repo.writeAudit({ actorId: viewer.id, action: "consent.ai_processing", entityType: "consent_records", entityId: viewer.id, clientId: viewer.id });
    revalidatePath("/client");
    return { ok: true, message: "Thanks. You're all set." };
  } catch (e) {
    return failure(e, "agreement");
  }
}
