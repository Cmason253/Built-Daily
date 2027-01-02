"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireClient } from "@/lib/auth/viewer";
import { getNow } from "@/lib/config/env";
import { addDays, toDateKey } from "@/lib/domain/dates";
import {
  assignPlanSchema, buildPlan, clientMealTimeSchema, keepClientMealTimes, mealCheckSchema, checkinSchema, clientSwapSchema, getTemplate, onTarget, slotRole, SWAP_GROUPS,
  type AssignPlanInput, type CheckinInput, type ClientSwapInput, type Swaps,
} from "@/lib/domain/nutrition";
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
    const built = buildPlan(v.templateKey, v.calories, v.swaps, v.edits);
    const store = await getNutritionStore();
    const prev = await store.getPlan(v.clientId);
    await store.savePlan(viewer.id, {
      clientId: v.clientId, templateKey: built.templateKey, name: built.name, calories: built.calories, targets: built.targets,
      waterGlasses: v.waterGlasses, meals: built.meals, allergens: built.allergens, swaps: built.swaps, clientSwaps: {}, edits: built.edits, notes: v.notes || null,
      mealTimes: built.meals.map((_, i) => v.mealTimes[i] ?? null),
      // The client's own meal times survive a re-save unless the meals themselves changed.
      clientMealTimes: keepClientMealTimes(prev, built.meals),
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

/**
 * Client swaps a food in their own plan. Allowed only for foods the app offers: same group as the slot,
 * and the re-balanced day still meets the mentor's calories and macros. Targets never change.
 */
export async function swapMyFood(input: ClientSwapInput): Promise<ActionResult> {
  try {
    const v = clientSwapSchema.parse(input);
    const viewer = await requireClient();
    const store = await getNutritionStore();
    const plan = await store.getPlan(viewer.id);
    const t = plan && getTemplate(plan.templateKey);
    if (!plan || !t) throw new UserFacingError("You don't have a meal plan yet.");
    const role = slotRole(t, v.slot);
    if (!role || !SWAP_GROUPS[role].includes(v.food)) throw new UserFacingError("That food can't go there.");
    const [mi, ii] = v.slot.split(".").map(Number);
    const base = plan.swaps[v.slot] ?? t.meals[mi].items[ii].food; // what the mentor set for this slot
    const clientSwaps: Swaps = { ...plan.clientSwaps };
    if (v.food === base) delete clientSwaps[v.slot]; else clientSwaps[v.slot] = v.food;
    const built = buildPlan(plan.templateKey, plan.calories, { ...plan.swaps, ...clientSwaps }, plan.edits);
    if (v.food !== base && !onTarget(built)) throw new UserFacingError("That swap would take you off your targets. Pick another option.");
    await store.saveClientSwaps(viewer.id, { clientSwaps, meals: built.meals, allergens: built.allergens });
    await (await getRepository()).writeAudit({ actorId: viewer.id, action: "nutrition.client_swap", entityType: "nutrition_plans", entityId: viewer.id, clientId: viewer.id });
    revalidatePath("/client/nutrition");
    return { ok: true, message: v.food === base ? "Back to your mentor's choice." : `Swapped. Portions adjusted to keep you on target.` };
  } catch (e) {
    return failure(e, "nutrition swap");
  }
}

/** Client drops all of their own swaps and goes back to the mentor's plan. */
export async function resetMySwaps(): Promise<ActionResult> {
  try {
    const viewer = await requireClient();
    const store = await getNutritionStore();
    const plan = await store.getPlan(viewer.id);
    if (!plan) throw new UserFacingError("You don't have a meal plan yet.");
    const built = buildPlan(plan.templateKey, plan.calories, plan.swaps, plan.edits);
    await store.saveClientSwaps(viewer.id, { clientSwaps: {}, meals: built.meals, allergens: built.allergens });
    await (await getRepository()).writeAudit({ actorId: viewer.id, action: "nutrition.client_swaps_reset", entityType: "nutrition_plans", entityId: viewer.id, clientId: viewer.id });
    revalidatePath("/client/nutrition");
    return { ok: true, message: "Back to your mentor's plan." };
  } catch (e) {
    return failure(e, "nutrition swap");
  }
}

/** Client ticks (or unticks) a meal from their plan as eaten today. Optional; not a commitment. */
export async function setMealEaten(input: { mealIndex: number; done: boolean }): Promise<ActionResult> {
  try {
    const v = mealCheckSchema.parse(input);
    const viewer = await requireClient();
    const repo = await getRepository();
    const profile = await repo.getProfile(viewer.id);
    if (!profile) throw new UserFacingError("Your profile isn't ready yet.");
    const store = await getNutritionStore();
    const plan = await store.getPlan(viewer.id);
    if (!plan || v.mealIndex >= plan.meals.length) throw new UserFacingError("That meal isn't in your plan.");
    const today = toDateKey(getNow(), profile.timezone);
    await store.setMealCheck(viewer.id, today, v.mealIndex, v.done);
    await repo.writeAudit({ actorId: viewer.id, action: v.done ? "nutrition.meal_checked" : "nutrition.meal_unchecked", entityType: "nutrition_meal_checks", entityId: `${today}:${v.mealIndex}`, clientId: viewer.id });
    revalidatePath("/client");
    revalidatePath("/client/nutrition");
    return { ok: true, message: v.done ? `${plan.meals[v.mealIndex].name} checked off.` : "Unchecked." };
  } catch (e) {
    return failure(e, "meal check");
  }
}

/** Client moves a meal on their own timeline, or puts it back to the plan's time (time = null). */
export async function setMyMealTime(input: { mealIndex: number; time: string | null }): Promise<ActionResult> {
  try {
    const v = clientMealTimeSchema.parse(input);
    const viewer = await requireClient();
    const store = await getNutritionStore();
    const plan = await store.getPlan(viewer.id);
    if (!plan || v.mealIndex >= plan.meals.length) throw new UserFacingError("That meal isn't in your plan.");
    const times = plan.meals.map((_, i) => (i === v.mealIndex ? v.time : plan.clientMealTimes?.[i] ?? null));
    await store.saveClientMealTimes(viewer.id, times);
    const repo = await getRepository();
    await repo.writeAudit({ actorId: viewer.id, action: "nutrition.meal_time_moved", entityType: "nutrition_plans", entityId: viewer.id, clientId: viewer.id });
    refresh(viewer.id);
    const name = plan.meals[v.mealIndex].name;
    return { ok: true, message: v.time ? `${name} moved.` : `${name} is back to your plan's time.` };
  } catch (e) {
    return failure(e, "meal time");
  }
}

/** The coach moves a meal for the client (time = null puts it back to the default). It also clears the client's own move for that meal. */
export async function setClientMealTime(input: { clientId: string; mealIndex: number; time: string | null }): Promise<ActionResult> {
  try {
    const v = clientMealTimeSchema.extend({ clientId: z.uuid() }).parse(input);
    const { viewer, repo } = await coachGuard(v.clientId);
    const store = await getNutritionStore();
    const plan = await store.getPlan(v.clientId);
    if (!plan || v.mealIndex >= plan.meals.length) throw new UserFacingError("That meal isn't in the plan.");
    const { updatedAt: _u, ...rest } = plan;
    void _u;
    await store.savePlan(viewer.id, {
      ...rest,
      mealTimes: plan.meals.map((_, i) => (i === v.mealIndex ? v.time : plan.mealTimes?.[i] ?? null)),
      clientMealTimes: plan.meals.map((_, i) => (i === v.mealIndex ? null : plan.clientMealTimes?.[i] ?? null)),
    });
    await repo.writeAudit({ actorId: viewer.id, action: "nutrition.meal_time_set", entityType: "nutrition_plans", entityId: v.clientId, clientId: v.clientId });
    refresh(v.clientId);
    const name = plan.meals[v.mealIndex].name;
    return { ok: true, message: v.time ? `${name} moved.` : `${name} is back to its default time.` };
  } catch (e) {
    return failure(e, "meal time");
  }
}
