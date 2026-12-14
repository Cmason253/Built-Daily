"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { dataMode, env } from "@/lib/config/env";
import { applicationAnswers, applicationSchema, type ApplicationInput } from "@/lib/domain/enrollment";
import { getEnrollmentStore } from "@/lib/enrollment/store";
import { createEnrollmentCheckout } from "@/lib/payments/stripe";
import { rateLimit } from "@/lib/security/rate-limit";
import { enrollmentOpen } from "./enrollment/availability";
import { fulfillPaidCheckout } from "./enrollment/fulfillment";

export type EnrollResult = { ok: true; url: string } | { ok: false; error: string };

async function requestOrigin(): Promise<string> {
  if (env.NEXT_PUBLIC_SITE_URL) return env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

/** Step 1: validate the application, store it (and a CRM lead), and send the applicant to payment. */
export async function submitApplication(input: ApplicationInput): Promise<EnrollResult> {
  if (!rateLimit(`enroll:${await clientIp()}`, 5, 10 * 60_000).ok) {
    return { ok: false, error: "Too many attempts. Please try again in a few minutes." };
  }
  const parsed = applicationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form." };
  if (!(await enrollmentOpen())) return { ok: false, error: "Online enrollment isn't open yet." };
  const a = parsed.data;
  try {
    const store = await getEnrollmentStore();
    const plan = (await store.listPlans()).find((p) => p.id === a.planId);
    if (!plan) return { ok: false, error: "Choose how you'd like to pay." };
    const { id } = await store.createApplication(a, applicationAnswers(a));
    if (dataMode() === "demo") {
      await store.markCheckoutStarted(id, `cs_demo_${id}`);
      return { ok: true, url: `/enroll/checkout?application=${id}` };
    }
    const session = await createEnrollmentCheckout({ applicationId: id, email: a.email, plan, origin: await requestOrigin() });
    await store.markCheckoutStarted(id, session.id);
    return { ok: true, url: session.url };
  } catch (e) {
    console.error("enrollment submit failed", e instanceof Error ? e.name : "unknown"); // never log the application
    return { ok: false, error: "We couldn't start checkout. Please try again." };
  }
}

/** Demo mode only: stands in for Stripe Checkout + the webhook, running the same fulfillment code. */
export async function completeDemoPayment(applicationId: string): Promise<{ ok: true; clientId: string } | { ok: false; error: string }> {
  if (dataMode() !== "demo") return { ok: false, error: "Not available." };
  const id = z.uuid().safeParse(applicationId);
  if (!id.success) return { ok: false, error: "Unknown application." };
  const store = await getEnrollmentStore();
  const app = await store.getApplication(id.data);
  if (!app) return { ok: false, error: "Unknown application." };
  const plan = (await store.listPlans()).find((p) => p.id === app.planId)!;
  const { clientId } = await fulfillPaidCheckout(store, {
    applicationId: app.id,
    checkoutSessionId: `cs_demo_${app.id}`,
    paidAt: new Date().toISOString(),
    amountCents: plan.kind === "one_time" ? plan.totalCents : plan.installmentCents,
    paymentIntentId: null,
    subscriptionId: plan.kind === "installments" ? `sub_demo_${app.id}` : null,
    invoiceId: null,
    customerId: null,
    receiptUrl: null,
  }, await requestOrigin());
  return { ok: true, clientId };
}
