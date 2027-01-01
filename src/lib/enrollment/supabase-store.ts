import "server-only";
import { createSupabaseAdminClient } from "../supabase/admin";
import type { MentorshipPlan } from "../domain/enrollment";
import type { ApplicationRecord, EnrollmentStore } from "./store";

/** Supabase implementation (service role). All multi-row writes happen inside migration 16's functions. */

type Res = { data: unknown; error: { message: string; code?: string } | null };
/** Throws on error (naming the operation only, never row data) and narrows away null. */
function check<R extends Res>(r: R, what: string): NonNullable<R["data"]> {
  if (r.error) throw new Error(`${what} failed (${r.error.code ?? "db"})`);
  return r.data as NonNullable<R["data"]>;
}

export function supabaseEnrollmentStore(): EnrollmentStore {
  const sb = createSupabaseAdminClient();

  async function profileIdByEmail(email: string): Promise<string | null> {
    const r = check(await sb.from("profiles").select("id").eq("email", email.toLowerCase()).limit(1), "profile lookup");
    return r?.[0]?.id ?? null;
  }

  return {
    async listPlans() {
      const rows = check(
        await sb.from("payment_plans")
          .select("id, name, kind, total_amount_cents, installment_count, installment_amount_cents, billing_interval, currency, products!inner(sku, is_active)")
          .eq("products.sku", "private-mentorship").eq("products.is_active", true)
          .eq("is_active", true).eq("is_custom", false).in("kind", ["one_time", "installments"])
          .order("installment_count", { ascending: true }),
        "plans",
      );
      return rows.map((r): MentorshipPlan => ({
        id: r.id, name: r.name, kind: r.kind as MentorshipPlan["kind"],
        totalCents: r.total_amount_cents ?? r.installment_amount_cents * (r.installment_count ?? 1),
        installmentCount: r.installment_count ?? 1, installmentCents: r.installment_amount_cents ?? r.total_amount_cents,
        interval: (r.billing_interval as MentorshipPlan["interval"]) ?? null, currency: r.currency,
      }));
    },

    async createApplication(a, answers) {
      const lead = check(
        await sb.from("leads").insert({
          full_name: a.fullName, email: a.email, phone: a.phone || null, occupation: a.personal.occupation,
          is_business_owner: a.personal.isBusinessOwner, referral_source: a.referralSource || "Website enrollment",
          primary_goals: a.personal.desiredOutcomes.slice(0, 2000), stage: "payment_pending",
        }).select("id").single(),
        "lead",
      );
      const app = check(
        await sb.from("enrollment_applications").insert({
          lead_id: lead.id, payment_plan_id: a.planId, full_name: a.fullName, email: a.email, phone: a.phone || null,
          timezone: a.timezone, answers, terms_accepted_at: new Date().toISOString(),
        }).select("id").single(),
        "application",
      );
      await sb.from("lead_activities").insert({ lead_id: lead.id, kind: "note", summary: "Submitted the online enrollment application" });
      return { id: app.id };
    },

    async markCheckoutStarted(id, sessionId) {
      check(await sb.from("enrollment_applications").update({ status: "checkout_started", stripe_checkout_session_id: sessionId }).eq("id", id).eq("status", "submitted"), "application update");
    },

    async getApplication(id) {
      const res = await sb.from("enrollment_applications").select("id, payment_plan_id, full_name, email, timezone, status, client_id").eq("id", id).maybeSingle();
      if (res.error) throw new Error(`application failed (${res.error.code ?? "db"})`);
      const r = res.data;
      return r ? ({ id: r.id, planId: r.payment_plan_id, fullName: r.full_name, email: r.email, timezone: r.timezone, status: r.status, clientId: r.client_id } as ApplicationRecord) : null;
    },

    async ensureAccount(app, inviteRedirect) {
      const existing = await profileIdByEmail(app.email);
      if (existing) return { userId: existing, invited: false };
      const { data, error } = await sb.auth.admin.inviteUserByEmail(app.email, {
        data: { full_name: app.fullName, timezone: app.timezone },
        redirectTo: inviteRedirect,
      });
      if (error) {
        // Created concurrently (webhook retry): use the account that now exists.
        const again = await profileIdByEmail(app.email);
        if (again) return { userId: again, invited: false };
        throw new Error(`invite failed (${error.code ?? error.status ?? "auth"})`);
      }
      return { userId: data.user.id, invited: true };
    },

    async provision(p) {
      const id = check(
        await sb.rpc("provision_enrollment", {
          p_application_id: p.applicationId, p_user_id: p.userId, p_paid_at: p.paidAt, p_amount_cents: p.amountCents,
          p_payment_intent: p.paymentIntentId, p_checkout_session: p.checkoutSessionId, p_subscription: p.subscriptionId,
          p_invoice: p.invoiceId, p_receipt_url: p.receiptUrl,
        }),
        "provision",
      );
      const { data: e } = await sb.from("program_enrollments").select("mentor_id").eq("id", id as string).maybeSingle();
      return { enrollmentId: id as string, mentorId: (e?.mentor_id as string | undefined) ?? null };
    },

    async markFailed(id, reason) {
      await sb.from("enrollment_applications").update({ status: "failed", failure_reason: reason.slice(0, 500) }).eq("id", id).neq("status", "provisioned");
    },

    async recordInstallment(p) {
      const rows = check(
        await sb.rpc("record_installment_payment", {
          p_subscription: p.subscriptionId, p_invoice: p.invoiceId, p_amount_cents: p.amountCents, p_paid_at: p.paidAt,
          p_payment_intent: p.paymentIntentId, p_receipt_url: p.receiptUrl,
        }),
        "installment",
      ) as { paid: number; total: number }[] | null;
      return rows?.[0] ? { paid: rows[0].paid, total: rows[0].total } : null;
    },

    async recordInstallmentFailure(subscriptionId, invoiceId, reason) {
      check(await sb.rpc("record_installment_failure", { p_subscription: subscriptionId, p_invoice: invoiceId, p_reason: reason }), "installment failure");
    },

    async completeSubscription(subscriptionId) {
      check(await sb.rpc("complete_installment_subscription", { p_subscription: subscriptionId }), "subscription complete");
    },

    async recordRefund(paymentIntentId, refundedCents) {
      check(await sb.rpc("record_refund", { p_payment_intent: paymentIntentId, p_refunded_cents: refundedCents }), "refund");
    },

    async flagPaymentIssue(i) {
      check(await sb.rpc("flag_payment_issue", { p_kind: i.kind, p_reference: i.reference, p_title: i.title, p_notes: i.notes }), "payment alert");
    },

    async claimEvent(id, type, livemode) {
      return check(await sb.rpc("claim_stripe_event", { p_id: id, p_type: type, p_livemode: livemode }), "event claim") as boolean;
    },

    async finishEvent(id, status, error) {
      await sb.rpc("finish_stripe_event", { p_id: id, p_status: status, p_error: error ?? null });
    },
  };
}
