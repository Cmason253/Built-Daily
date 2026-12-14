import "server-only";
import type Stripe from "stripe";
import { installmentCancelAt } from "@/lib/domain/enrollment";
import type { EnrollmentStore, PaidCheckout } from "@/lib/enrollment/store";
import { getStripe } from "@/lib/payments/stripe";

/**
 * What happens after money moves. Called by the verified Stripe webhook (and by the simulated
 * checkout in demo mode). Every step is idempotent: Stripe retries, and events can arrive out of order.
 */

/** Where the "set your password" invite lands (must be on the Supabase redirect allow-list). */
export const inviteRedirect = (origin: string) => `${origin}/auth/confirm?next=${encodeURIComponent("/auth/update-password?welcome=1")}`;

export async function fulfillPaidCheckout(store: EnrollmentStore, paid: PaidCheckout, origin: string) {
  const app = await store.getApplication(paid.applicationId);
  if (!app) throw new Error("Unknown application");
  if (app.status === "provisioned" && app.clientId) return { clientId: app.clientId, invited: false };
  try {
    const { userId, invited } = await store.ensureAccount(app, inviteRedirect(origin));
    await store.provision({ ...paid, userId });
    return { clientId: userId, invited };
  } catch (e) {
    await store.markFailed(paid.applicationId, e instanceof Error ? e.message : "provisioning failed");
    throw e;
  }
}

const id = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : v?.id ?? null);

/** Route one verified Stripe event. Returns "ignored" for events that aren't ours. */
export async function handleStripeEvent(store: EnrollmentStore, event: Stripe.Event): Promise<"processed" | "ignored"> {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const s = event.data.object;
      if (s.metadata?.kind !== "enrollment" || !s.metadata.application_id) return "ignored";
      if (s.payment_status !== "paid") return "ignored"; // async methods confirm later
      const subscriptionId = id(s.subscription);
      if (subscriptionId) await capInstallments(subscriptionId, s.metadata.plan_id, store);
      await fulfillPaidCheckout(store, {
        applicationId: s.metadata.application_id,
        checkoutSessionId: s.id,
        paidAt: new Date(event.created * 1000).toISOString(),
        amountCents: s.amount_total ?? 0,
        paymentIntentId: id(s.payment_intent),
        subscriptionId,
        invoiceId: id(s.invoice),
        customerId: id(s.customer),
        receiptUrl: null,
      }, s.metadata.origin || "");
      return "processed";
    }

    case "invoice.paid": {
      const inv = event.data.object;
      const subscriptionId = id(inv.parent?.subscription_details?.subscription);
      if (!subscriptionId || !inv.id) return "ignored";
      const paymentIntentId = await invoicePaymentIntent(inv.id);
      const result = await store.recordInstallment({
        subscriptionId, invoiceId: inv.id, amountCents: inv.amount_paid,
        paidAt: new Date((inv.status_transitions?.paid_at ?? event.created) * 1000).toISOString(),
        paymentIntentId, receiptUrl: inv.hosted_invoice_url ?? null,
      });
      if (!result) return "ignored"; // first invoice before checkout completes: the checkout event records it
      if (result.paid >= result.total) {
        // Agreed number of payments reached: stop billing now (cancel_at is the backstop).
        await getStripe().subscriptions.cancel(subscriptionId, { prorate: false, invoice_now: false }).catch((e: { code?: string }) => {
          if (e?.code !== "resource_missing") throw e;
        });
        await store.completeSubscription(subscriptionId);
      }
      return "processed";
    }

    case "invoice.payment_failed": {
      const inv = event.data.object;
      const subscriptionId = id(inv.parent?.subscription_details?.subscription);
      if (!subscriptionId || !inv.id) return "ignored";
      await store.recordInstallmentFailure(subscriptionId, inv.id, `Card payment failed (attempt ${inv.attempt_count ?? 1}). Stripe retries automatically.`);
      return "processed";
    }

    case "charge.refunded": {
      const ch = event.data.object;
      const pi = id(ch.payment_intent);
      if (!pi) return "ignored";
      await store.recordRefund(pi, ch.amount_refunded);
      return "processed";
    }

    default:
      return "ignored";
  }
}

/** Belt and braces for fixed installments: the subscription can never bill past the agreed count. */
async function capInstallments(subscriptionId: string, planId: string | undefined, store: EnrollmentStore) {
  const stripe = getStripe();
  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  if (sub.cancel_at || !planId) return;
  const plan = (await store.listPlans()).find((p) => p.id === planId);
  if (!plan || plan.kind !== "installments") return;
  const start = sub.items.data[0]?.current_period_start ?? sub.start_date;
  await stripe.subscriptions.update(subscriptionId, { cancel_at: installmentCancelAt(start, plan), proration_behavior: "none" });
}

async function invoicePaymentIntent(invoiceId: string): Promise<string | null> {
  try {
    const inv = await getStripe().invoices.retrieve(invoiceId, { expand: ["payments"] });
    const p = inv.payments?.data?.[0]?.payment;
    return p && "payment_intent" in p ? id(p.payment_intent as string | { id: string } | null) : null;
  } catch {
    return null; // refunds just won't match this installment; the payment itself is still recorded
  }
}
