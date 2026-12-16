"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireClient } from "@/lib/auth/viewer";
import { getNow } from "@/lib/config/env";
import { addDays, toDateKey } from "@/lib/domain/dates";
import { assignPlanSchema, buildPlan, checkinSchema, type AssignPlanInput, type CheckinInput } from "@/lib/domain/nutrition";
import { getNutritionStore } from "@/lib/nutrition/store";
import { getRepository } from "@/lib/repo";
import { notifyPlanUpdated } from "./notify-events";
import { coachGuard, failure, UserFacingError, type ActionResult } from "./shared";

/**
 * Nutrition plans (written by the client's coach) and daily nutrition check-ins (written by the client).
 * The plan is rebuilt on the server from template + calories, so a client can never be sent portions
 * the planner didn't produce. Audits carry ids only; no targets or check-in values are logged.
 */

const refresh = (clientId: string) => {
  revalidatePath(`/mentor/clients/${clientId}`);
  revalidatePath(`/mentor/clients/${clientId}/nutrition`);
  revalidatePath("/client/nutrition");
  revalidatePath("/client");
};

export async function assignNutritionPlan(input: AssignPlanInput): Promise<ActionResult> {
  try {
    const v = assignPlanSchema.parse(input);
    const { viewer, repo } = await coachGuard(v.clientId);
    const built = buildPlan(v.templateKey, v.calories, v.swaps);
    await (await getNutritionStore()).savePlan(viewer.id, {
      clientId: v.clientId, templateKey: built.templateKey, name: built.name, calories: built.calories, targets: built.targets,
      waterGlasses: v.waterGlasses, meals: built.meals, allergens: built.allergens, swaps: built.swaps, notes: v.notes || null,
    });
    await repo.writeAudit({ actorId: viewer.id, action: "nutrition.plan_assigned", entityType: "nutrition_plans", entityId: v.clientId, clientId: v.clientId });
    notifyPlanUpdated(v.clientId, viewer.profile.fullName, "nutrition plan");
    refresh(v.clientId);
    return { ok: true, message: "Nutrition plan saved. Your client can see it now." };
  } catch (e) {
    return failure(e, "nutrition plan");
  }
}

export async function removeNutritionPlan(input: { clientId: string }): Promise<ActionResult> {
  try {
    const { clientId } = z.object({ clientId: z.uuid() }).parse(input);
    const { viewer, repo } = await coachGuard(clientId);
    await (await getNutritionStore()).deletePlan(clientId);
    await repo.writeAudit({ actorId: viewer.id, action: "nutrition.plan_removed", entityType: "nutrition_plans", entityId: clientId, clientId });
    refresh(clientId);
    return { ok: true, message: "Nutrition plan removed. Check-in history is kept." };
  } catch (e) {
    return failure(e, "nutrition plan");
  }
}

const checkinInput = checkinSchema.extend({ day: z.enum(["today", "yesterday"]).default("today") });

export async function saveNutritionCheckin(input: CheckinInput & { day?: "today" | "yesterday" }): Promise<ActionResult> {
  try {
    const v = checkinInput.parse(input);
    const viewer = await requireClient();
    const repo = await getRepository();
    const profile = await repo.getProfile(viewer.id);
    if (!profile) throw new UserFacingError("Your profile isn't ready yet.");
    const today = toDateKey(getNow(), profile.timezone);
    const date = v.day === "yesterday" ? addDays(today, -1) : today;
    await (await getNutritionStore()).saveCheckin(viewer.id, { date, planRating: v.planRating, proteinHit: v.proteinHit, waterGlasses: v.waterGlasses, produce: v.produce });
    await repo.writeAudit({ actorId: viewer.id, action: "nutrition.checkin", entityType: "nutrition_checkins", entityId: date, clientId: viewer.id });
    revalidatePath("/client/nutrition");
    revalidatePath("/client");
    return { ok: true, message: "Nutrition check-in saved." };
  } catch (e) {
    return failure(e, "nutrition check-in");
  }
}

/** Client switch for nutrition tracking (also offered during onboarding). */
export async function setNutritionEnabled(on: boolean): Promise<ActionResult> {
  try {
    const value = z.boolean().parse(on);
    const viewer = await requireClient();
    const repo = await getRepository();
    await repo.updateClientPreferences(viewer.id, { nutritionFeaturesEnabled: value });
    await repo.writeAudit({ actorId: viewer.id, action: value ? "nutrition.enabled" : "nutrition.disabled", entityType: "client_profiles", entityId: viewer.id, clientId: viewer.id });
    revalidatePath("/client/settings");
    revalidatePath("/client/nutrition");
    revalidatePath("/client");
    return { ok: true, message: value ? "Nutrition is on." : "Nutrition is off. Your plan stays saved if you turn it back on." };
  } catch (e) {
    return failure(e, "nutrition preference");
  }
}
