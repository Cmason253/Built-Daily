import Stripe from "stripe";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  applicationSchema, enrollmentStartDate, installmentCancelAt, planDetail, planHeadline, type ApplicationInput, type MentorshipPlan,
} from "@/lib/domain/enrollment";
import type { EnrollmentStore } from "@/lib/enrollment/store";

// Fake TEST-mode credentials (never real) so the Stripe helpers load. Set before the modules import env.
const WHSEC = "whsec_unitTestOnlyNotARealSecret";
process.env.STRIPE_SECRET_KEY = "sk_test_unitOnlyNotARealKey";
process.env.STRIPE_WEBHOOK_SECRET = WHSEC;

let verifyWebhook: typeof import("@/lib/payments/stripe").verifyWebhook;
let stripeConfigured: typeof import("@/lib/payments/stripe").stripeConfigured;
let checkoutTaxParams: typeof import("@/lib/payments/stripe").checkoutTaxParams;
let handleStripeEvent: typeof import("@/server/enrollment/fulfillment").handleStripeEvent;
beforeAll(async () => {
  ({ verifyWebhook, stripeConfigured, checkoutTaxParams } = await import("@/lib/payments/stripe"));
  ({ handleStripeEvent } = await import("@/server/enrollment/fulfillment"));
});

const FULL: MentorshipPlan = { id: "00000000-0000-4000-8000-000000000022", name: "Paid in full", kind: "one_time", totalCents: 200000, installmentCount: 1, installmentCents: 200000, interval: null, currency: "usd" };
const WEEKLY: MentorshipPlan = { id: "00000000-0000-4000-8000-000000000024", name: "Eight weekly payments", kind: "installments", totalCents: 220000, installmentCount: 8, installmentCents: 27500, interval: "week", currency: "usd" };
const MONTHLY: MentorshipPlan = { ...WEEKLY, id: "00000000-0000-4000-8000-000000000023", name: "Two payments", totalCents: 210000, installmentCount: 2, installmentCents: 105000, interval: "month" };

describe("plans and dates", () => {
  it("describes each payment option plainly", () => {
    expect(planHeadline(FULL)).toBe("$2,000 today");
    expect(planHeadline(MONTHLY)).toBe("2 × $1,050, monthly");
    expect(planHeadline(WEEKLY)).toBe("8 × $275, weekly");
    expect(planDetail(WEEKLY)).toMatch(/until 8 payments \(\$2,200 total\)\. Charging stops automatically/);
  });

  it("starts the program on the first Monday at least three days after payment", () => {
    expect(enrollmentStartDate("2026-12-16")).toBe("2026-12-21"); // Wed → Mon
    expect(enrollmentStartDate("2026-12-14")).toBe("2026-12-21"); // Mon → next Mon (needs 3 days' notice)
    expect(enrollmentStartDate("2026-12-18")).toBe("2026-12-21"); // Fri → Mon (exactly 3 days)
    expect(enrollmentStartDate("2026-12-19")).toBe("2026-12-28"); // Sat → only 2 days, so the week after
  });

  it("caps installment subscriptions at exactly the agreed number of periods", () => {
    const start = Date.UTC(2026, 11, 16) / 1000;
    expect(installmentCancelAt(start, WEEKLY)).toBe(Date.UTC(2027, 1, 10) / 1000); // +56 days
    expect(installmentCancelAt(start, MONTHLY)).toBe(Date.UTC(2027, 1, 16) / 1000); // +2 months
  });
});

const valid: ApplicationInput = {
  planId: FULL.id, fullName: "Jordan Fictional", email: "  Jordan@Demo.BuiltDaily.test ", phone: "(555) 010-0100", timezone: "America/Chicago",
  personal: { occupation: "Owner", isBusinessOwner: true, typicalDay: "Busy", whyNow: "Growing", desiredOutcomes: "Consistency" },
  fitness: { activityLevel: "light", fitnessGoals: "Get stronger", hasLimitations: false },
  acceptTerms: true,
};

describe("application form validation", () => {
  it("accepts a complete application and normalises the email", () => {
    const r = applicationSchema.safeParse(valid);
    expect(r.success).toBe(true);
    expect(r.success && r.data.email).toBe("jordan@demo.builtdaily.test");
  });

  it("requires the terms, the core answers and a professional-review acknowledgement for limitations", () => {
    expect(applicationSchema.safeParse({ ...valid, acceptTerms: false }).success).toBe(false);
    expect(applicationSchema.safeParse({ ...valid, personal: { ...valid.personal, whyNow: " " } }).success).toBe(false);
    expect(applicationSchema.safeParse({ ...valid, fitness: { ...valid.fitness, hasLimitations: true } }).success).toBe(false);
    expect(applicationSchema.safeParse({ ...valid, fitness: { ...valid.fitness, hasLimitations: true, professionalReviewAcknowledged: true } }).success).toBe(true);
  });

  it("rejects bots that fill the hidden honeypot and malformed phone numbers", () => {
    expect(applicationSchema.safeParse({ ...valid, website: "http://spam.example" }).success).toBe(false);
    expect(applicationSchema.safeParse({ ...valid, phone: "<script>" }).success).toBe(false);
  });
});

describe("Stripe Tax at checkout", () => {
  it("prices are always tax-exclusive; tax is calculated only when switched on", () => {
    const off = checkoutTaxParams(false);
    expect(off.priceTaxBehavior).toBe("exclusive");
    expect(off.session).toEqual({});
    const on = checkoutTaxParams(true, "txcd_20060045");
    expect(on.session).toEqual({ automatic_tax: { enabled: true }, billing_address_collection: "required" });
    expect(on.productTaxCode).toBe("txcd_20060045");
  });
});

describe("Stripe webhook verification", () => {
  const payload = JSON.stringify({ id: "evt_test_1", object: "event", type: "charge.refunded", data: { object: {} } });
  const sign = (body: string, secret = WHSEC) => Stripe.webhooks.generateTestHeaderString({ payload: body, secret });

  it("uses test-mode keys only (live keys need explicit approval)", () => expect(stripeConfigured()).toBe(true));

  it("accepts a correctly signed event", () => {
    expect(verifyWebhook(payload, sign(payload)).id).toBe("evt_test_1");
  });

  it("rejects unsigned, tampered or wrongly-signed events", () => {
    expect(() => verifyWebhook(payload, null)).toThrow();
    expect(() => verifyWebhook(payload.replace("evt_test_1", "evt_forged"), sign(payload))).toThrow();
    expect(() => verifyWebhook(payload, sign(payload, "whsec_someoneElse"))).toThrow();
  });
});

function fakeStore(overrides: Partial<EnrollmentStore> = {}): EnrollmentStore {
  return {
    listPlans: vi.fn(async () => [FULL, MONTHLY, WEEKLY]),
    createApplication: vi.fn(), markCheckoutStarted: vi.fn(),
    getApplication: vi.fn(async (id: string) => ({ id, planId: FULL.id, fullName: "Jordan Fictional", email: "jordan@demo.builtdaily.test", timezone: "UTC", status: "checkout_started" as const, clientId: null })),
    ensureAccount: vi.fn(async () => ({ userId: "user-1", invited: true })),
    provision: vi.fn(async () => ({ enrollmentId: "enr-1" })),
    markFailed: vi.fn(), recordInstallment: vi.fn(async () => ({ paid: 3, total: 8 })), recordInstallmentFailure: vi.fn(),
    completeSubscription: vi.fn(), recordRefund: vi.fn(), flagPaymentIssue: vi.fn(), claimEvent: vi.fn(async () => true), finishEvent: vi.fn(),
    ...overrides,
  };
}
const event = (type: string, object: Record<string, unknown>) => ({ id: "evt_1", type, created: 1797379200, data: { object } }) as unknown as Stripe.Event;

describe("payment fulfillment", () => {
  it("a paid enrollment checkout creates the account and provisions the program", async () => {
    const store = fakeStore();
    const r = await handleStripeEvent(store, event("checkout.session.completed", {
      id: "cs_1", payment_status: "paid", amount_total: 200000, payment_intent: "pi_1", customer: "cus_1", subscription: null, invoice: null,
      metadata: { kind: "enrollment", application_id: "app-1", plan_id: FULL.id, origin: "https://example.test" },
    }));
    expect(r).toBe("processed");
    expect(store.ensureAccount).toHaveBeenCalledWith(expect.objectContaining({ id: "app-1" }), expect.stringContaining("https://example.test/auth/confirm"));
    expect(store.provision).toHaveBeenCalledWith(expect.objectContaining({ userId: "user-1", amountCents: 200000, paymentIntentId: "pi_1", checkoutSessionId: "cs_1" }));
  });

  it("ignores checkouts that aren't enrollments or aren't paid yet", async () => {
    const store = fakeStore();
    expect(await handleStripeEvent(store, event("checkout.session.completed", { id: "cs_2", payment_status: "paid", metadata: { kind: "other" } }))).toBe("ignored");
    expect(await handleStripeEvent(store, event("checkout.session.completed", { id: "cs_3", payment_status: "unpaid", metadata: { kind: "enrollment", application_id: "app-1" } }))).toBe("ignored");
    expect(await handleStripeEvent(store, event("customer.created", {}))).toBe("ignored");
    expect(store.provision).not.toHaveBeenCalled();
  });

  it("an already-provisioned application is not provisioned twice", async () => {
    const store = fakeStore({ getApplication: vi.fn(async (id: string) => ({ id, planId: FULL.id, fullName: "J", email: "j@demo.builtdaily.test", timezone: "UTC", status: "provisioned" as const, clientId: "user-1" })) });
    await handleStripeEvent(store, event("checkout.session.completed", { id: "cs_1", payment_status: "paid", metadata: { kind: "enrollment", application_id: "app-1" } }));
    expect(store.provision).not.toHaveBeenCalled();
  });

  it("marks the application failed when provisioning breaks, so it can be retried", async () => {
    const store = fakeStore({ provision: vi.fn(async () => { throw new Error("db down"); }) });
    await expect(handleStripeEvent(store, event("checkout.session.completed", { id: "cs_1", payment_status: "paid", metadata: { kind: "enrollment", application_id: "app-1" } }))).rejects.toThrow();
    expect(store.markFailed).toHaveBeenCalledWith("app-1", "db down");
  });

  it("records installments, failures and refunds against the right subscription", async () => {
    const store = fakeStore();
    const sub = { parent: { subscription_details: { subscription: "sub_1" } } };
    // invoice.paid looks up the payment intent from Stripe; offline it degrades to null without failing.
    expect(await handleStripeEvent(store, event("invoice.paid", { id: "in_3", amount_paid: 27500, ...sub }))).toBe("processed");
    expect(store.recordInstallment).toHaveBeenCalledWith(expect.objectContaining({ subscriptionId: "sub_1", invoiceId: "in_3", amountCents: 27500 }));
    expect(store.completeSubscription).not.toHaveBeenCalled(); // 3 of 8: keep billing

    await handleStripeEvent(store, event("invoice.payment_failed", { id: "in_4", attempt_count: 1, ...sub }));
    expect(store.recordInstallmentFailure).toHaveBeenCalledWith("sub_1", "in_4", expect.stringMatching(/retries automatically/));

    await handleStripeEvent(store, event("charge.refunded", { payment_intent: "pi_9", amount_refunded: 27500 }));
    expect(store.recordRefund).toHaveBeenCalledWith("pi_9", 27500);
  });

  it("disputes, fraud warnings and failed delayed payments each raise an admin alert", async () => {
    const store = fakeStore();
    expect(await handleStripeEvent(store, event("charge.dispute.created", { id: "dp_1", amount: 27500, currency: "usd", reason: "product_not_received", evidence_details: { due_by: 1797984000 } }))).toBe("processed");
    expect(store.flagPaymentIssue).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "dispute", reference: "dp_1", title: "Payment disputed: $275.00" }));

    expect(await handleStripeEvent(store, event("radar.early_fraud_warning.created", { id: "issfr_1", charge: "ch_1", fraud_type: "unauthorized_use_of_card" }))).toBe("processed");
    expect(store.flagPaymentIssue).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "fraud_warning", reference: "issfr_1" }));

    expect(await handleStripeEvent(store, event("checkout.session.async_payment_failed", { id: "cs_9", customer_email: "jordan@demo.builtdaily.test", metadata: { kind: "enrollment", application_id: "app-9" } }))).toBe("processed");
    expect(store.markFailed).toHaveBeenCalledWith("app-9", "Delayed payment failed");
    expect(store.flagPaymentIssue).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "payment_failed", reference: "cs_9" }));
    expect(store.provision).not.toHaveBeenCalled();
  });
});
