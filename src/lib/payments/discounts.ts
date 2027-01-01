import "server-only";
import { randomUUID } from "node:crypto";
import type Stripe from "stripe";
import { dataMode } from "../config/env";
import type { DiscountCode, DiscountCodeInput } from "../domain/discounts";
import { expiryTimestamp } from "../domain/discounts";
import { getStripe, stripeConfigured, stripeKeyMode } from "./stripe";

export class DiscountUserError extends Error {}

export interface DiscountStore {
  /** "stripe-live" / "stripe-test" / "demo"; null when payments aren't set up. */
  mode: "stripe-live" | "stripe-test" | "demo";
  list(): Promise<DiscountCode[]>;
  create(input: DiscountCodeInput): Promise<DiscountCode>;
  setActive(id: string, active: boolean): Promise<void>;
  /** Removes the code from the list for good. Clients already paying with it keep their discount. */
  remove(id: string): Promise<void>;
}

const CURRENCY = "usd";
const dateKey = (ts: number | null) => (ts ? new Date(ts * 1000).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }) : null);

function fromStripe(p: Stripe.PromotionCode): DiscountCode | null {
  const c = p.promotion.coupon;
  if (!c || typeof c === "string") return null;
  const kind = c.percent_off ? "percent" : "amount";
  return {
    id: p.id, code: p.code, kind,
    value: kind === "percent" ? Math.round(c.percent_off ?? 0) : Math.round((c.amount_off ?? 0) / 100),
    active: p.active, timesRedeemed: p.times_redeemed, maxRedemptions: p.max_redemptions,
    expiresOn: dateKey(p.expires_at), createdAt: new Date(p.created * 1000).toISOString(),
  };
}

function stripeStore(): DiscountStore {
  const stripe = getStripe();
  return {
    mode: stripeKeyMode() === "live" ? "stripe-live" : "stripe-test",
    async list() {
      const res = await stripe.promotionCodes.list({ limit: 100, expand: ["data.promotion.coupon"] });
      return res.data.filter((p) => p.metadata?.deleted !== "1").map(fromStripe).filter((d): d is DiscountCode => d !== null);
    },
    async create(v) {
      const existing = await stripe.promotionCodes.list({ code: v.code, active: true, limit: 1 });
      if (existing.data.length) throw new DiscountUserError(`${v.code} already exists. Pick a different code.`);
      // Percent codes come off every installment; a fixed amount comes off once (the first payment).
      const coupon = await stripe.coupons.create(v.kind === "percent"
        ? { percent_off: v.value, duration: "forever", name: v.code, metadata: { source: "built_daily" } }
        : { amount_off: v.value * 100, currency: CURRENCY, duration: "once", name: v.code, metadata: { source: "built_daily" } });
      try {
        const promo = await stripe.promotionCodes.create({
          promotion: { type: "coupon", coupon: coupon.id },
          code: v.code,
          ...(v.maxRedemptions ? { max_redemptions: v.maxRedemptions } : {}),
          ...(v.expiresOn ? { expires_at: expiryTimestamp(v.expiresOn) } : {}),
          metadata: { source: "built_daily" },
          expand: ["promotion.coupon"],
        });
        return fromStripe(promo)!;
      } catch (e) {
        await stripe.coupons.del(coupon.id).catch(() => {});
        const msg = (e as { message?: string }).message ?? "";
        if (/already exists|in use/i.test(msg)) throw new DiscountUserError(`${v.code} was used before. Pick a different code.`);
        throw e;
      }
    },
    async setActive(id, active) {
      await stripe.promotionCodes.update(id, { active });
    },
    async remove(id) {
      // Stripe can't delete a promotion code: switch it off, hide it, then delete its coupon so it can never be used again.
      const p = await stripe.promotionCodes.update(id, { active: false, metadata: { deleted: "1" } });
      const coupon = p.promotion.coupon;
      const couponId = typeof coupon === "string" ? coupon : coupon?.id;
      if (couponId) await stripe.coupons.del(couponId).catch(() => {});
    },
  };
}

type DemoState = { codes: DiscountCode[] };
const g = globalThis as unknown as { __bdDiscounts?: DemoState };

function demoStore(): DiscountStore {
  const s = (g.__bdDiscounts ??= { codes: [] });
  return {
    mode: "demo",
    async list() { return [...s.codes].sort((a, b) => b.createdAt.localeCompare(a.createdAt)); },
    async create(v) {
      if (s.codes.some((c) => c.code === v.code)) throw new DiscountUserError(`${v.code} already exists. Pick a different code.`);
      const d: DiscountCode = { id: `promo_${randomUUID()}`, code: v.code, kind: v.kind, value: v.value, active: true, timesRedeemed: 0, maxRedemptions: v.maxRedemptions, expiresOn: v.expiresOn, createdAt: new Date().toISOString() };
      s.codes.push(d);
      return d;
    },
    async setActive(id, active) {
      const d = s.codes.find((c) => c.id === id);
      if (!d) throw new DiscountUserError("That code no longer exists.");
      d.active = active;
    },
    async remove(id) {
      s.codes = s.codes.filter((c) => c.id !== id);
    },
  };
}

/** Null when there is nowhere to keep codes (live site without Stripe set up). */
export function getDiscountStore(): DiscountStore | null {
  if (stripeConfigured()) return stripeStore();
  if (dataMode() === "demo") return demoStore();
  return null;
}
