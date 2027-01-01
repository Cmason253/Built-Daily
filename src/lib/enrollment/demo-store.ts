import "server-only";
import { randomUUID } from "node:crypto";
import { DEMO_IDS, DEMO_MENTORSHIP_PLANS, type DemoApplication } from "../demo/seed";
import { demoDb } from "../repo/demo";
import { addDays, toDateKey } from "../domain/dates";
import { enrollmentStartDate } from "../domain/enrollment";
import type { OnboardingResponses } from "../domain/onboarding";
import type { Payment } from "../domain/types";
import type { EnrollmentStore } from "./store";

/** In-memory mirror of migration 16's provisioning functions, for demo mode and the e2e suite. */

const monthsLater = (d: string, n: number) => {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCMonth(x.getUTCMonth() + n);
  return x.toISOString().slice(0, 10);
};

function plan(id: string) {
  const p = DEMO_MENTORSHIP_PLANS.find((x) => x.id === id);
  if (!p) throw new Error("Unknown plan");
  return p;
}

const describe = (p: ReturnType<typeof plan>, n: number) =>
  p.kind === "one_time" ? "Mentorship — paid in full" : `Mentorship — ${p.interval === "week" ? "weekly " : ""}payment ${n} of ${p.installmentCount}`;

export const demoEnrollmentStore: EnrollmentStore = {
  async listPlans() {
    return structuredClone(DEMO_MENTORSHIP_PLANS);
  },

  async createApplication(a, answers) {
    const db = demoDb();
    const now = new Date().toISOString();
    const leadId = randomUUID();
    db.leads.push({ id: leadId, fullName: a.fullName, email: a.email, phone: a.phone || null, stage: "payment_pending", convertedClientId: null, createdAt: now });
    const app: DemoApplication = {
      id: randomUUID(), leadId, planId: a.planId, fullName: a.fullName, email: a.email, phone: a.phone || null, timezone: a.timezone,
      answers, status: "submitted", checkoutSessionId: null, clientId: null, enrollmentId: null, createdAt: now,
    };
    db.applications.push(app);
    return { id: app.id };
  },

  async markCheckoutStarted(id, sessionId) {
    const a = demoDb().applications.find((x) => x.id === id);
    if (a && a.status === "submitted") Object.assign(a, { status: "checkout_started", checkoutSessionId: sessionId });
  },

  async getApplication(id) {
    const a = demoDb().applications.find((x) => x.id === id);
    return a ? { id: a.id, planId: a.planId, fullName: a.fullName, email: a.email, timezone: a.timezone, status: a.status, clientId: a.clientId } : null;
  },

  async ensureAccount(app) {
    const db = demoDb();
    const existing = db.profiles.find((p) => p.email.toLowerCase() === app.email.toLowerCase());
    if (existing) return { userId: existing.id, invited: false };
    const id = randomUUID();
    db.profiles.push({ id, email: app.email, fullName: app.fullName, preferredName: null, timezone: app.timezone, avatarUrl: null, roles: [] });
    return { userId: id, invited: true };
  },

  async provision(p) {
    const db = demoDb();
    const a = db.applications.find((x) => x.id === p.applicationId);
    if (!a) throw new Error("Unknown application");
    if (a.status === "provisioned" && a.enrollmentId) return { enrollmentId: a.enrollmentId };
    const profile = db.profiles.find((x) => x.id === p.userId);
    if (!profile) throw new Error("Account profile missing");
    if (db.enrollments.some((e) => e.clientId === p.userId && (e.status === "active" || e.status === "pending"))) {
      throw new Error("This person already has an active enrollment");
    }
    const pl = plan(a.planId);
    const mentorId = DEMO_IDS.mentor;
    const personal = a.answers.personal as OnboardingResponses["personal"];
    const fitness = a.answers.fitness as OnboardingResponses["fitness"];

    if (!profile.roles.includes("client")) profile.roles.push("client");
    Object.assign(profile, { fullName: a.fullName, timezone: a.timezone });
    if (!db.clientProfiles.some((c) => c.clientId === p.userId)) {
      db.clientProfiles.push({
        clientId: p.userId, status: "on_track", occupation: personal?.occupation ?? null, isBusinessOwner: personal?.isBusinessOwner ?? null, primaryGoals: [],
        faithCommitmentsEnabled: false, nutritionFeaturesEnabled: true, weightFeaturesEnabled: true, aiProcessingEnabled: false,
      });
    }
    if (!db.assignments.some((x) => x.clientId === p.userId)) db.assignments.push({ mentorId, clientId: p.userId });

    const paidOn = toDateKey(new Date(p.paidAt), a.timezone);
    const start = enrollmentStartDate(paidOn, 3);
    const template = db.templates[0];
    const enrollmentId = randomUUID();
    db.enrollments.push({ id: enrollmentId, clientId: p.userId, mentorId, programName: "Eight-Week Private Mentorship", startDate: start, endDate: addDays(start, template.durationWeeks * 7), status: "active", durationWeeks: template.durationWeeks });
    for (const w of template.weeks) db.enrollmentWeeks.push({ enrollmentId, clientId: p.userId, week: { ...structuredClone(w), mentorNotes: null } });

    db.onboarding = db.onboarding.filter((o) => o.clientId !== p.userId);
    db.onboarding.push({ clientId: p.userId, steps: { account: new Date().toISOString() }, responses: { ...(personal ? { personal } : {}), ...(fitness ? { fitness } : {}) }, completedAt: null, createdAt: new Date().toISOString() });

    const payment = (n: number, extra: Partial<Payment>): Payment => ({
      id: randomUUID(), clientId: p.userId, description: describe(pl, n), amountCents: pl.installmentCents, status: "scheduled", dueDate: null,
      paidAt: null, installmentNumber: n, installmentsTotal: pl.installmentCount, productKind: "mentorship", ...extra,
    });
    db.payments.push(payment(1, { status: "succeeded", amountCents: p.amountCents, dueDate: paidOn, paidAt: p.paidAt }));
    for (let n = 2; n <= pl.installmentCount; n++) {
      db.payments.push(payment(n, { dueDate: pl.interval === "week" ? addDays(paidOn, (n - 1) * 7) : monthsLater(paidOn, n - 1) }));
    }
    if (pl.kind === "installments" && p.subscriptionId) {
      db.subscriptions.push({ id: p.subscriptionId, clientId: p.userId, enrollmentId, total: pl.installmentCount, paid: 1, status: "active" });
    }

    const lead = db.leads.find((l) => l.id === a.leadId);
    if (lead) Object.assign(lead, { stage: "enrolled", convertedClientId: p.userId });
    Object.assign(a, { status: "provisioned", clientId: p.userId, enrollmentId, checkoutSessionId: a.checkoutSessionId ?? p.checkoutSessionId });

    db.mentorTasks.push({
      id: randomUUID(), mentorId, clientId: p.userId, title: `Welcome ${a.fullName}: new enrollment`,
      notes: `${a.fullName} enrolled online (${pl.name}). Program starts ${start}. They are completing onboarding now.`,
      priority: "high", showInPriorities: true, dueDate: paidOn, completedAt: null, createdAt: new Date().toISOString(),
    });
    db.auditLogs.push({ actorId: "system", action: "enrollment.provisioned", entityType: "enrollment", entityId: enrollmentId, clientId: p.userId, createdAt: new Date().toISOString() });
    return { enrollmentId, mentorId };
  },

  async markFailed(id) {
    const a = demoDb().applications.find((x) => x.id === id);
    if (a && a.status !== "provisioned") a.status = "failed";
  },

  async recordInstallment(p) {
    const db = demoDb();
    const s = db.subscriptions.find((x) => x.id === p.subscriptionId);
    if (!s) return null;
    const next = db.payments
      .filter((x) => x.clientId === s.clientId && x.productKind === "mentorship" && x.status !== "succeeded")
      .sort((x, y) => (x.installmentNumber ?? 0) - (y.installmentNumber ?? 0))[0];
    if (next) Object.assign(next, { status: "succeeded", paidAt: p.paidAt, amountCents: p.amountCents });
    s.paid = Math.min(s.total, db.payments.filter((x) => x.clientId === s.clientId && x.productKind === "mentorship" && x.status === "succeeded").length);
    if (s.status === "past_due") s.status = "active";
    return { paid: s.paid, total: s.total };
  },

  async recordInstallmentFailure(subscriptionId) {
    const db = demoDb();
    const s = db.subscriptions.find((x) => x.id === subscriptionId);
    if (!s) return;
    const next = db.payments
      .filter((x) => x.clientId === s.clientId && (x.status === "scheduled" || x.status === "pending"))
      .sort((x, y) => (x.installmentNumber ?? 0) - (y.installmentNumber ?? 0))[0];
    if (next) next.status = "failed";
    s.status = "past_due";
  },

  async completeSubscription(id) {
    const s = demoDb().subscriptions.find((x) => x.id === id);
    if (s) s.status = "completed";
  },

  async recordRefund() {
    // Demo payments carry no processor ids; refunds are exercised against the database in tests/rls.
  },

  async flagPaymentIssue(i) {
    const db = demoDb();
    if (db.auditLogs.some((a) => a.action === "payment.flagged" && a.entityId === i.reference)) return;
    const now = new Date().toISOString();
    db.mentorTasks.push({ id: randomUUID(), mentorId: DEMO_IDS.mentor, clientId: null, title: i.title.slice(0, 200), notes: i.notes.slice(0, 2000),
      priority: "high", showInPriorities: true, dueDate: now.slice(0, 10), completedAt: null, createdAt: now });
    db.auditLogs.push({ actorId: "system", action: "payment.flagged", entityType: "stripe", entityId: i.reference, clientId: null, createdAt: now });
  },

  async claimEvent(id) {
    const db = demoDb();
    const e = db.stripeEvents.find((x) => x.id === id);
    if (!e) { db.stripeEvents.push({ id, status: "received" }); return true; }
    if (e.status === "failed") { e.status = "received"; return true; }
    return false;
  },

  async finishEvent(id, status) {
    const e = demoDb().stripeEvents.find((x) => x.id === id);
    if (e) e.status = status;
  },
};
