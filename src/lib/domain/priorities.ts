/**
 * Today's Priorities — a derived, administrative queue (ADR-004, ADR-008).
 *
 * Triggers are strictly behavioural/administrative (missed check-in, overdue assessment,
 * unread message, upcoming session, payment). The queue never infers mental-health
 * conditions or psychological risk and is not crisis monitoring.
 */
import { addDays, formatDateKey, formatDayLabel, formatTime, startOfWeek, zonedTimeToUtc } from "./dates";
import type { ClientSummary } from "./summary";
import type { MentorTask, PriorityAction, PriorityLevel } from "./types";

export type PriorityTrigger =
  | "support_request"
  | "missed_checkins"
  | "outstanding_payment"
  | "unread_messages"
  | "upcoming_session"
  | "overdue_assessment"
  | "missed_workout"
  | "needs_encouragement"
  | "graduation_approaching"
  | "commitments_complete"
  | "manual";

export type PriorityActionKind = "message" | "session_prep" | "review_checkin" | "payment" | "profile";

export interface PriorityItem {
  key: string;
  clientId: string;
  clientName: string;
  clientInitials: string;
  clientAvatarUrl?: string | null;
  trigger: PriorityTrigger;
  label: string;
  reason: string;
  level: PriorityLevel;
  baseLevel: PriorityLevel;
  overridden: boolean;
  recommendedAction: string;
  actionKind: PriorityActionKind;
  /** When the condition started (for "time outstanding"). */
  since: string;
  /** For time-bound items (sessions), when it is due. */
  dueAt: string | null;
  taskId: string | null;
}

export const LEVEL_RANK: Record<PriorityLevel, number> = { high: 0, medium: 1, low: 2 };

const TRIGGER_RANK: Record<PriorityTrigger, number> = {
  support_request: 0,
  manual: 1,
  outstanding_payment: 2,
  missed_checkins: 3,
  unread_messages: 4,
  upcoming_session: 5,
  overdue_assessment: 6,
  missed_workout: 7,
  needs_encouragement: 8,
  graduation_approaching: 9,
  commitments_complete: 10,
};

export const TRIGGER_LABELS: Record<PriorityTrigger, string> = {
  support_request: "Requested check-in",
  missed_checkins: "Missed check-ins",
  outstanding_payment: "Payment",
  unread_messages: "Unread messages",
  upcoming_session: "Upcoming session",
  overdue_assessment: "Assessment overdue",
  missed_workout: "Workout not logged",
  needs_encouragement: "Encouragement",
  graduation_approaching: "Graduation",
  commitments_complete: "Recognition",
  manual: "Manual",
};

export interface PriorityRuleConfig {
  /** Hours an unread client message waits before it becomes a priority. */
  unreadAfterHours: number;
  /** Session within this many hours → priority. */
  sessionWithinHours: number;
  /** Days remaining at or below which graduation prep is flagged. */
  graduationWithinDays: number;
  /** 7-day completion % below which encouragement is suggested. */
  encouragementBelowPct: number;
  /** 7-day completion % at or above which recognition is suggested. */
  recognitionAtPct: number;
}

export const DEFAULT_RULES: PriorityRuleConfig = {
  unreadAfterHours: 2,
  sessionWithinHours: 24,
  graduationWithinDays: 10,
  encouragementBelowPct: 60,
  recognitionAtPct: 90,
};

export interface BuildQueueInput {
  clients: ClientSummary[];
  actions: PriorityAction[];
  tasks: MentorTask[];
  now: Date;
  mentorTimezone: string;
  /** Payment items only for super administrators. */
  includePayments: boolean;
  rules?: PriorityRuleConfig;
}

export interface PriorityQueue {
  items: PriorityItem[];
  hiddenCount: { completed: number; snoozed: number };
}

export function buildPriorityQueue(input: BuildQueueInput): PriorityQueue {
  const rules = input.rules ?? DEFAULT_RULES;
  const { now, mentorTimezone: tz } = input;
  const nowIso = now.toISOString();
  const raw: Omit<PriorityItem, "level" | "overridden">[] = [];

  for (const c of input.clients) {
    if (c.status === "paused" || c.status === "graduated") continue;
    const base = { clientId: c.id, clientName: c.name, clientInitials: c.initials, clientAvatarUrl: c.avatarUrl, dueAt: null, taskId: null };
    const startOfClientDay = (d: string) => zonedTimeToUtc(d, "00:00", c.timezone).toISOString();

    if (c.openSupportRequest) {
      raw.push({
        ...base,
        key: `${c.id}:support_request:${c.openSupportRequest.date}`,
        trigger: "support_request",
        label: TRIGGER_LABELS.support_request,
        reason: `Asked for a mentor check-in in their ${formatDateKey(c.openSupportRequest.date, { weekday: "long" })} reflection.`,
        baseLevel: "high",
        recommendedAction: "Reply today or offer a short call.",
        actionKind: "review_checkin",
        since: c.openSupportRequest.submittedAt,
      });
    }

    if (c.missedCheckinDays >= 2) {
      const lastDate = c.lastCheckin?.date ?? addDays(c.today, -c.missedCheckinDays - 1);
      raw.push({
        ...base,
        key: `${c.id}:missed_checkins:${lastDate}`,
        trigger: "missed_checkins",
        label: TRIGGER_LABELS.missed_checkins,
        reason: `No evening check-in for ${c.missedCheckinDays} days.`,
        baseLevel: c.missedCheckinDays >= 4 ? "high" : "medium",
        recommendedAction: "Send the missed check-in message.",
        actionKind: "message",
        since: startOfClientDay(addDays(lastDate, 1)),
      });
    }

    if (input.includePayments && c.outstandingPayment) {
      const p = c.outstandingPayment;
      raw.push({
        ...base,
        key: `${c.id}:outstanding_payment:${p.id}:${p.status}`,
        trigger: "outstanding_payment",
        label: TRIGGER_LABELS.outstanding_payment,
        reason:
          p.status === "failed"
            ? `${p.description} failed ($${(p.amountCents / 100).toFixed(0)}).`
            : `${p.description} is past due ($${(p.amountCents / 100).toFixed(0)}).`,
        baseLevel: p.status === "failed" ? "high" : "medium",
        recommendedAction: "Confirm payment method and resend the payment link.",
        actionKind: "payment",
        since: p.dueDate ? startOfClientDay(p.dueDate) : nowIso,
      });
    }

    if (c.unreadMessages > 0 && c.oldestUnreadAt) {
      const hours = (now.getTime() - new Date(c.oldestUnreadAt).getTime()) / 3_600_000;
      if (hours >= rules.unreadAfterHours) {
        raw.push({
          ...base,
          key: `${c.id}:unread_messages:${c.oldestUnreadId}`,
          trigger: "unread_messages",
          label: TRIGGER_LABELS.unread_messages,
          reason: `${c.unreadMessages} unread message${c.unreadMessages > 1 ? "s" : ""}.`,
          baseLevel: hours >= 24 ? "high" : "medium",
          recommendedAction: "Reply during your next review block.",
          actionKind: "message",
          since: c.oldestUnreadAt,
        });
      }
    }

    if (c.nextSession) {
      const hoursUntil = (new Date(c.nextSession.startsAt).getTime() - now.getTime()) / 3_600_000;
      if (hoursUntil <= rules.sessionWithinHours) {
        raw.push({
          ...base,
          key: `${c.id}:upcoming_session:${c.nextSession.id}`,
          trigger: "upcoming_session",
          label: TRIGGER_LABELS.upcoming_session,
          reason: `Mentorship session ${formatDayLabel(c.nextSession.startsAt, tz, now).toLowerCase()} at ${formatTime(c.nextSession.startsAt, tz)}.`,
          baseLevel: "medium",
          recommendedAction: "Review commitments, goals and last session notes.",
          actionKind: "session_prep",
          since: nowIso,
          dueAt: c.nextSession.startsAt,
        });
      }
    }

    if (c.overdueAssessment) {
      const a = c.overdueAssessment;
      const name = a.kind === "week_4" ? "Week-four" : a.kind === "week_8" ? "Week-eight" : a.kind === "onboarding" ? "Onboarding" : "Custom";
      raw.push({
        ...base,
        key: `${c.id}:overdue_assessment:${a.id}`,
        trigger: "overdue_assessment",
        label: TRIGGER_LABELS.overdue_assessment,
        reason: `${name} self-assessment overdue by ${a.daysOverdue} day${a.daysOverdue > 1 ? "s" : ""}.`,
        baseLevel: "medium",
        recommendedAction: "Send a reminder, or complete it together on the next call.",
        actionKind: "message",
        since: startOfClientDay(addDays(a.dueDate, 1)),
      });
    }

    if (c.missedWorkoutYesterday) {
      const day = addDays(c.today, -1);
      raw.push({
        ...base,
        key: `${c.id}:missed_workout:${day}:${c.missedWorkoutYesterday.id}`,
        trigger: "missed_workout",
        label: TRIGGER_LABELS.missed_workout,
        reason: `Scheduled “${c.missedWorkoutYesterday.title}” was not logged yesterday.`,
        baseLevel: "low",
        recommendedAction: "Ask how training went; reschedule or excuse it.",
        actionKind: "message",
        since: startOfClientDay(addDays(day, 1)),
      });
    }

    const weekKey = startOfWeek(c.today);
    // Encouragement and recognition only once there is enough signal (≥ 3 program days).
    const enoughHistory = (c.position?.dayOfProgram ?? 0) >= 3;
    if (enoughHistory && c.completion7d !== null && c.completion7d < rules.encouragementBelowPct) {
      raw.push({
        ...base,
        key: `${c.id}:needs_encouragement:${weekKey}`,
        trigger: "needs_encouragement",
        label: TRIGGER_LABELS.needs_encouragement,
        reason: `Completed ${c.completion7d}% of scheduled commitments in the last 7 days.`,
        baseLevel: "low",
        recommendedAction: "Send encouragement; consider simplifying commitments.",
        actionKind: "message",
        since: startOfClientDay(weekKey),
      });
    }
    if (enoughHistory && c.completion7d !== null && c.completion7d >= rules.recognitionAtPct) {
      raw.push({
        ...base,
        key: `${c.id}:commitments_complete:${weekKey}`,
        trigger: "commitments_complete",
        label: TRIGGER_LABELS.commitments_complete,
        reason: `Completed ${c.completion7d}% of scheduled commitments in the last 7 days.`,
        baseLevel: "low",
        recommendedAction: "Recognize the consistency.",
        actionKind: "message",
        since: startOfClientDay(weekKey),
      });
    }

    if (c.position && !c.position.finished && c.position.daysRemaining <= rules.graduationWithinDays) {
      raw.push({
        ...base,
        key: `${c.id}:graduation_approaching`,
        trigger: "graduation_approaching",
        label: TRIGGER_LABELS.graduation_approaching,
        reason: `Graduates in ${c.position.daysRemaining} day${c.position.daysRemaining === 1 ? "" : "s"}.`,
        baseLevel: "low",
        recommendedAction: "Prepare the 90-day plan and the renewal conversation.",
        actionKind: "profile",
        since: startOfClientDay(addDays(c.today, -(rules.graduationWithinDays - c.position.daysRemaining))),
      });
    }
  }

  // Manual priorities (mentor_tasks flagged show_in_priorities)
  const byId = new Map(input.clients.map((c) => [c.id, c]));
  for (const t of input.tasks) {
    if (!t.showInPriorities || t.completedAt || !t.clientId) continue;
    const c = byId.get(t.clientId);
    if (!c) continue;
    raw.push({
      key: `task:${t.id}`,
      clientId: c.id,
      clientName: c.name,
      clientInitials: c.initials,
      clientAvatarUrl: c.avatarUrl,
      trigger: "manual",
      label: TRIGGER_LABELS.manual,
      reason: t.title,
      baseLevel: t.priority,
      recommendedAction: t.notes ?? "Mentor-added priority.",
      actionKind: "profile",
      since: t.createdAt,
      dueAt: null,
      taskId: t.id,
    });
  }

  const actions = new Map(input.actions.map((a) => [a.priorityKey, a]));
  let completed = 0;
  let snoozed = 0;
  const items: PriorityItem[] = [];
  for (const r of raw) {
    const a = actions.get(r.key);
    if (a?.status === "completed") {
      completed++;
      continue;
    }
    if (a?.status === "snoozed" && a.snoozedUntil && new Date(a.snoozedUntil) > now) {
      snoozed++;
      continue;
    }
    const level = a?.levelOverride ?? r.baseLevel;
    items.push({ ...r, level, overridden: !!a?.levelOverride && a.levelOverride !== r.baseLevel });
  }

  items.sort(
    (a, b) =>
      LEVEL_RANK[a.level] - LEVEL_RANK[b.level] ||
      TRIGGER_RANK[a.trigger] - TRIGGER_RANK[b.trigger] ||
      a.since.localeCompare(b.since),
  );
  return { items, hiddenCount: { completed, snoozed } };
}

/** Snooze presets relative to the mentor's working schedule. */
export function snoozeUntil(
  preset: "afternoon" | "tomorrow" | "next_week",
  now: Date,
  tz: string,
  settings: { morningReviewTime: string; afternoonReviewTime: string; workingDays: number[] },
  today: string,
): Date {
  const nextWorkingDay = (from: string) => {
    let d = addDays(from, 1);
    for (let i = 0; i < 7 && !settings.workingDays.includes(new Date(d + "T00:00:00Z").getUTCDay()); i++) d = addDays(d, 1);
    return d;
  };
  if (preset === "afternoon") {
    const t = zonedTimeToUtc(today, settings.afternoonReviewTime, tz);
    if (t > now) return t;
    return zonedTimeToUtc(nextWorkingDay(today), settings.morningReviewTime, tz);
  }
  if (preset === "tomorrow") return zonedTimeToUtc(nextWorkingDay(today), settings.morningReviewTime, tz);
  // next_week: following Monday morning review
  const monday = addDays(startOfWeek(today), 7);
  return zonedTimeToUtc(monday, settings.morningReviewTime, tz);
}

