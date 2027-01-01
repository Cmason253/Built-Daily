import "server-only";
import type { Application, MentorshipPlan } from "../domain/enrollment";

/**
 * Privileged data access for the public enrollment flow. Applicants have no account yet, so this
 * runs with server authority (service role in Supabase mode). Only server actions and the verified
 * Stripe webhook may use it; never import it from a component.
 */

export interface ApplicationRecord {
  id: string;
  planId: string;
  fullName: string;
  email: string;
  timezone: string;
  status: "submitted" | "checkout_started" | "provisioned" | "failed" | "cancelled";
  clientId: string | null;
}

export interface PaidCheckout {
  applicationId: string;
  checkoutSessionId: string;
  paidAt: string; // ISO
  amountCents: number;
  paymentIntentId: string | null;
  subscriptionId: string | null;
  invoiceId: string | null;
  customerId: string | null;
  receiptUrl: string | null;
}

export interface InstallmentPaid {
  subscriptionId: string;
  invoiceId: string;
  amountCents: number;
  paidAt: string;
  paymentIntentId: string | null;
  receiptUrl: string | null;
}

export interface EnrollmentStore {
  /** Active mentorship plans, cheapest-commitment last (paid in full first). */
  listPlans(): Promise<MentorshipPlan[]>;
  createApplication(a: Application, answers: Record<string, unknown>): Promise<{ id: string }>;
  markCheckoutStarted(applicationId: string, checkoutSessionId: string): Promise<void>;
  getApplication(applicationId: string): Promise<ApplicationRecord | null>;
  /** Find or create the applicant's login. `inviteRedirect` is where the set-password email lands. */
  ensureAccount(app: ApplicationRecord, inviteRedirect: string): Promise<{ userId: string; invited: boolean }>;
  /** mentorId: the coach the client was assigned (null when an earlier call already provisioned it). */
  provision(p: PaidCheckout & { userId: string }): Promise<{ enrollmentId: string; mentorId?: string | null }>;
  markFailed(applicationId: string, reason: string): Promise<void>;
  recordInstallment(p: InstallmentPaid): Promise<{ paid: number; total: number } | null>;
  recordInstallmentFailure(subscriptionId: string, invoiceId: string, reason: string): Promise<void>;
  completeSubscription(subscriptionId: string): Promise<void>;
  recordRefund(paymentIntentId: string, refundedCents: number): Promise<void>;
  /** Dispute, fraud warning or failed delayed payment: one high-priority admin task per Stripe object. */
  flagPaymentIssue(i: { kind: "dispute" | "fraud_warning" | "payment_failed"; reference: string; title: string; notes: string }): Promise<void>;
  /** Webhook idempotency: true the first time an event id is seen (or after a failed attempt). */
  claimEvent(id: string, type: string, livemode: boolean): Promise<boolean>;
  finishEvent(id: string, status: "processed" | "failed" | "ignored", error?: string): Promise<void>;
}

export async function getEnrollmentStore(): Promise<EnrollmentStore> {
  const { dataMode } = await import("../config/env");
  if (dataMode() === "supabase") return (await import("./supabase-store")).supabaseEnrollmentStore();
  return (await import("./demo-store")).demoEnrollmentStore;
}
