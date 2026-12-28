import "server-only";
import Stripe from "stripe";
import { env } from "../config/env";
import { planDetail, type MentorshipPlan } from "../domain/enrollment";

/**
 * Stripe integration. Card data never touches BUILT DAILY: applicants pay on Stripe Checkout and we
 * learn the outcome only from signature-verified webhooks.
 *
 * Safety: a LIVE key is refused unless BUILT_DAILY_ALLOW_LIVE_PAYMENTS=true (explicit approval).
 */

export function stripeKeyMode(): "test" | "live" | null {
  const k = env.STRIPE_SECRET_KEY;
  if (!k) return null;
  return k.includes("_live_") ? "live" : "test";
}

export function stripeConfigured(): boolean {
  const mode = stripeKeyMode();
  if (!mode || !env.STRIPE_WEBHOOK_SECRET) return false;
  return mode === "test" || env.BUILT_DAILY_ALLOW_LIVE_PAYMENTS === "true";
}

let client: Stripe | null = null;
export function getStripe(): Stripe {
  if (!stripeConfigured()) throw new Error("Stripe is not configured (or live keys are not approved)");
  client ??= new Stripe(env.STRIPE_SECRET_KEY!, { maxNetworkRetries: 2, appInfo: { name: "BUILT DAILY" } });
  return client;
}

export function stripeTaxEnabled(): boolean {
  return env.STRIPE_TAX_ENABLED === "true";
}

/**
 * Tax settings for a Checkout Session. Prices are always tax-exclusive: any sales tax is added on top
 * (decision by Corey, 2026-12-15). With tax on, Stripe calculates it from the buyer's billing address —
 * but only in jurisdictions with an active registration in Stripe Tax; elsewhere it adds $0.
 */
export function checkoutTaxParams(enabled: boolean, taxCode?: string) {
  return {
    priceTaxBehavior: "exclusive" as const,
    productTaxCode: taxCode,
    session: enabled ? { automatic_tax: { enabled: true }, billing_address_collection: "required" as const } : {},
  };
}

/** Tags Checkout Sessions so flows can be compared in the Stripe Dashboard (fixed 8-letter suffix). */
const INTEGRATION_SUFFIX = "bdmentor";

export const PROGRAM_PRODUCT_NAME = "BUILT DAILY — Eight-Week Private Mentorship";

/** Hosted Checkout for one application. One-time plans use payment mode; installments a subscription. */
export async function createEnrollmentCheckout(input: {
  applicationId: string;
  email: string;
  plan: MentorshipPlan;
  origin: string;
}): Promise<{ id: string; url: string }> {
  const { applicationId, email, plan, origin } = input;
  const metadata = { kind: "enrollment", application_id: applicationId, plan_id: plan.id, origin };
  const unitAmount = plan.kind === "one_time" ? plan.totalCents : plan.installmentCents;
  const tax = checkoutTaxParams(stripeTaxEnabled(), env.STRIPE_TAX_CODE);
  const session = await getStripe().checkout.sessions.create(
    {
      mode: plan.kind === "one_time" ? "payment" : "subscription",
      customer_email: email,
      client_reference_id: applicationId,
      metadata,
      line_items: [{
        quantity: 1,
        price_data: {
          currency: plan.currency,
          unit_amount: unitAmount,
          tax_behavior: tax.priceTaxBehavior,
          product_data: { name: PROGRAM_PRODUCT_NAME, description: planDetail(plan), ...(tax.productTaxCode ? { tax_code: tax.productTaxCode } : {}) },
          ...(plan.kind === "installments" ? { recurring: { interval: plan.interval ?? "month" } } : {}),
        },
      }],
      ...(plan.kind === "installments"
        ? { subscription_data: { metadata, description: `${PROGRAM_PRODUCT_NAME}: ${plan.installmentCount} payments` } }
        : { payment_intent_data: { metadata, description: PROGRAM_PRODUCT_NAME } }),
      ...tax.session,
      // Discount codes created in Settings → Discount codes (Stripe promotion codes).
      allow_promotion_codes: true,
      integration_identifier: `enrollment-${plan.kind === "one_time" ? "full" : "installments"}-${INTEGRATION_SUFFIX}`,
      success_url: `${origin}/enroll/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/enroll?canceled=1`,
    },
    { idempotencyKey: `enroll-checkout-${applicationId}` },
  );
  if (!session.url) throw new Error("Checkout session has no URL");
  return { id: session.id, url: session.url };
}

export function verifyWebhook(rawBody: string, signature: string | null): Stripe.Event {
  if (!signature || !env.STRIPE_WEBHOOK_SECRET) throw new Error("Missing signature");
  return getStripe().webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
}
