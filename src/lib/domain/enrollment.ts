import { z } from "zod";
import { ACTIVITY_LEVELS, type ActivityLevel } from "./onboarding";
import { addDays, weekdayOf, type DateKey } from "./dates";
import { PREFERRED_COACHES, type PreferredCoach } from "./application";

/** A purchasable way to pay for the mentorship (from payment_plans; prices are configurable). */
export interface MentorshipPlan {
  id: string;
  name: string;
  kind: "one_time" | "installments";
  totalCents: number;
  installmentCount: number;
  installmentCents: number;
  interval: "week" | "month" | null;
  currency: string;
}

export const formatUsd = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);

/** "$800 today" / "2 × $420, monthly" / "8 × $110, weekly". */
export function planHeadline(p: MentorshipPlan): string {
  if (p.kind === "one_time") return `${formatUsd(p.totalCents)} today`;
  return `${p.installmentCount} × ${formatUsd(p.installmentCents)}, ${p.interval === "week" ? "weekly" : "monthly"}`;
}

export function planDetail(p: MentorshipPlan): string {
  if (p.kind === "one_time") return "One payment. Nothing else is charged.";
  const every = p.interval === "week" ? "week" : "month";
  return `${formatUsd(p.installmentCents)} today, then every ${every} until ${p.installmentCount} payments (${formatUsd(p.totalCents)} total). Charging stops automatically.`;
}

/** Program starts on the first Monday at least `leadDays` after payment (mirrors app_private.enrollment_start_date). */
export function enrollmentStartDate(paidOn: DateKey, leadDays = 3): DateKey {
  let d = addDays(paidOn, Math.max(0, leadDays));
  while (weekdayOf(d) !== 1) d = addDays(d, 1);
  return d;
}

/**
 * When a fixed installment subscription must end: exactly `count` billing periods after the first one
 * started. Set as the Stripe subscription's cancel_at (with proration off) so it can never bill an
 * extra period, even if a webhook is missed. Returns unix seconds.
 */
export function installmentCancelAt(firstPeriodStartSec: number, plan: Pick<MentorshipPlan, "installmentCount" | "interval">): number {
  const start = new Date(firstPeriodStartSec * 1000);
  const end = new Date(start);
  if (plan.interval === "week") end.setUTCDate(end.getUTCDate() + 7 * plan.installmentCount);
  else end.setUTCMonth(end.getUTCMonth() + plan.installmentCount);
  return Math.floor(end.getTime() / 1000);
}

// ---------------------------------------------------------------------------
// The public application form. Same field names/limits as onboarding, so answers pre-fill it.

const text = (max: number) => z.string().trim().max(max);
const required = (max: number, msg: string) => z.string().trim().min(1, msg).max(max);

export const applicationSchema = z.object({
  planId: z.uuid("Choose how you'd like to pay."),
  fullName: required(120, "Enter your name."),
  email: z.string().trim().toLowerCase().max(320).pipe(z.email("Enter a valid email address.")),
  phone: text(32).regex(/^[0-9+().\-\s]*$/, "Use digits, spaces and + ( ) - only.").optional().default(""),
  timezone: text(64).min(1).default("America/Los_Angeles"),
  referralSource: text(120).optional().default(""),
  /** Optional coach from the /coaches page; becomes the client's mentor when payment clears (migration 39). */
  preferredCoach: z.union([z.enum(Object.keys(PREFERRED_COACHES) as [PreferredCoach, ...PreferredCoach[]]), z.literal("")], { message: "Choose a coach from the list." }).optional().default(""),
  personal: z.object({
    occupation: required(120, "Tell us what you do."),
    isBusinessOwner: z.boolean(),
    familyResponsibilities: text(1000).default(""),
    typicalDay: required(1500, "Describe a typical weekday."),
    currentPriorities: text(1500).default(""),
    whyNow: required(1500, "Tell us why now."),
    desiredOutcomes: required(1500, "Tell us what you want in eight weeks."),
  }),
  fitness: z.object({
    activityLevel: z.enum(Object.keys(ACTIVITY_LEVELS) as [ActivityLevel, ...ActivityLevel[]]),
    trainingExperience: text(1000).default(""),
    fitnessGoals: required(1000, "Share at least one fitness goal."),
    equipment: text(500).default(""),
    sleepHours: z.number().min(3).max(12).nullable().default(null),
    nutritionHabits: text(1000).default(""),
    hasLimitations: z.boolean(),
    limitationsNote: text(1000).default(""),
    professionalReviewAcknowledged: z.boolean().default(false),
  }).refine((f) => !f.hasLimitations || f.professionalReviewAcknowledged, {
    message: "Please confirm you'll check with a qualified professional.", path: ["professionalReviewAcknowledged"],
  }),
  acceptTerms: z.literal(true, "Please accept the terms and privacy policy."),
  /** Honeypot: real people never fill this hidden field. */
  website: z.string().max(0, "Something went wrong.").optional().default(""),
});
export type ApplicationInput = z.input<typeof applicationSchema>;
export type Application = z.output<typeof applicationSchema>;

/** What is stored in enrollment_applications.answers (and copied into onboarding responses). */
export function applicationAnswers(a: Application) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the acknowledgement is recorded by onboarding, not stored as an answer
  const { professionalReviewAcknowledged: _ack, ...fitness } = a.fitness;
  return { personal: a.personal, fitness, referralSource: a.referralSource || null, preferredCoach: a.preferredCoach || null };
}
