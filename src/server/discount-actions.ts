"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/viewer";
import { describeDiscount, discountCodeSchema } from "@/lib/domain/discounts";
import { DiscountUserError, getDiscountStore } from "@/lib/payments/discounts";
import { getRepository } from "@/lib/repo";
import { failure, UserFacingError, type ActionResult } from "./shared";

/** Discount codes: administrator only. Audits carry the Stripe id only. */
async function adminGuard() {
  const viewer = await requireStaff();
  if (!viewer.isAdmin) throw new UserFacingError("Only the administrator can manage discount codes.");
  const store = getDiscountStore();
  if (!store) throw new UserFacingError("Payments aren't set up yet, so codes can't be created.");
  return { viewer, store, repo: await getRepository() };
}

const fail = (e: unknown, scope: string): ActionResult => failure(e instanceof DiscountUserError ? new UserFacingError(e.message) : e, scope);

export async function createDiscountCode(input: z.input<typeof discountCodeSchema>): Promise<ActionResult> {
  try {
    const parsed = discountCodeSchema.safeParse(input);
    if (!parsed.success) throw new UserFacingError(parsed.error.issues[0]?.message ?? "Check the form.");
    const { viewer, store, repo } = await adminGuard();
    const d = await store.create(parsed.data);
    await repo.writeAudit({ actorId: viewer.id, action: "discount.created", entityType: "stripe_promotion_code", entityId: d.id, clientId: null });
    revalidatePath("/mentor/settings");
    return { ok: true, message: `${d.code} is live: ${describeDiscount(d)}.` };
  } catch (e) {
    return fail(e, "discount create");
  }
}

export async function setDiscountActive(input: { id: string; active: boolean }): Promise<ActionResult> {
  try {
    const { id, active } = z.object({ id: z.string().regex(/^promo_[A-Za-z0-9-]+$/), active: z.boolean() }).parse(input);
    const { viewer, store, repo } = await adminGuard();
    await store.setActive(id, active);
    await repo.writeAudit({ actorId: viewer.id, action: active ? "discount.turned_on" : "discount.turned_off", entityType: "stripe_promotion_code", entityId: id, clientId: null });
    revalidatePath("/mentor/settings");
    return { ok: true, message: active ? "Code turned back on." : "Code turned off. It can't be used anymore." };
  } catch (e) {
    return fail(e, "discount toggle");
  }
}

export async function deleteDiscountCode(input: { id: string }): Promise<ActionResult> {
  try {
    const { id } = z.object({ id: z.string().regex(/^promo_[A-Za-z0-9-]+$/) }).parse(input);
    const { viewer, store, repo } = await adminGuard();
    await store.remove(id);
    await repo.writeAudit({ actorId: viewer.id, action: "discount.deleted", entityType: "stripe_promotion_code", entityId: id, clientId: null });
    revalidatePath("/mentor/settings");
    return { ok: true, message: "Code deleted. Anyone already paying with it keeps their discount." };
  } catch (e) {
    return fail(e, "discount delete");
  }
}
