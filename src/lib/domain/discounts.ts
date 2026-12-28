import { z } from "zod";

/**
 * Discount codes. They live in Stripe (a coupon plus a customer-facing promotion code), so the
 * discount is applied, shown and enforced by Stripe Checkout itself. BUILT DAILY never computes it.
 */

export type DiscountKind = "percent" | "amount";

export interface DiscountCode {
  id: string;
  code: string;
  kind: DiscountKind;
  /** Percent (1–100) or whole dollars. */
  value: number;
  active: boolean;
  timesRedeemed: number;
  maxRedemptions: number | null;
  /** YYYY-MM-DD, last day the code works; null = no end date. */
  expiresOn: string | null;
  createdAt: string;
}

export const discountCodeSchema = z.object({
  code: z.string().trim().toUpperCase()
    .min(3, "Use at least 3 characters.").max(24, "Keep it to 24 characters or fewer.")
    .regex(/^[A-Z0-9_-]+$/, "Letters, numbers, dashes and underscores only (no spaces)."),
  kind: z.enum(["percent", "amount"]),
  value: z.coerce.number().int("Use a whole number.").positive("Enter an amount above 0."),
  maxRedemptions: z.union([z.literal(""), z.null(), z.coerce.number().int().min(1, "At least 1 use.").max(10000)]).optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  expiresOn: z.union([z.literal(""), z.null(), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.")]).optional()
    .transform((v) => (v ? v : null)),
}).superRefine((v, ctx) => {
  if (v.kind === "percent" && v.value > 100) ctx.addIssue({ code: "custom", path: ["value"], message: "A percent discount can't be more than 100." });
  if (v.kind === "amount" && v.value > 10000) ctx.addIssue({ code: "custom", path: ["value"], message: "That's more than the program costs." });
});
export type DiscountCodeInput = z.output<typeof discountCodeSchema>;

/** "20% off" / "$200 off". */
export function describeDiscount(d: { kind: DiscountKind; value: number }): string {
  return d.kind === "percent" ? `${d.value}% off` : `$${d.value.toLocaleString("en-US")} off`;
}

/** How the discount lands on each plan (percent: every payment; fixed amount: once). */
export function discountScope(kind: DiscountKind): string {
  return kind === "percent"
    ? "Paid in full: off the total. Payment plan: off every payment."
    : "Paid in full: off the total. Payment plan: off the first payment.";
}

/** End of the chosen day in the business's time zone, as a Unix timestamp. */
export function expiryTimestamp(dateKey: string, timeZone = "America/Los_Angeles"): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  const utcGuess = Date.UTC(y, m - 1, d, 23, 59, 59);
  const local = new Date(new Date(utcGuess).toLocaleString("en-US", { timeZone }));
  const offset = new Date(new Date(utcGuess).toLocaleString("en-US", { timeZone: "UTC" })).getTime() - local.getTime();
  return Math.floor((utcGuess + offset) / 1000);
}

export type DiscountState = "active" | "off" | "expired" | "used_up";
export function discountState(d: DiscountCode, now: Date): DiscountState {
  if (!d.active) return "off";
  if (d.expiresOn && expiryTimestamp(d.expiresOn) * 1000 < now.getTime()) return "expired";
  if (d.maxRedemptions !== null && d.timesRedeemed >= d.maxRedemptions) return "used_up";
  return "active";
}
