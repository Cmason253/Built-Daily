/**
 * Automated reminders — pure scheduling. Given "now", the enabled rules and each person's data, work out
 * which messages are due. The runner sends them and records each one under its idempotency key, so a
 * reminder can only ever go out once even though the job runs every hour.
 *
 * Content rules: plain, encouraging, administrative. No check-in text, scores, notes or numbers about
 * how someone is doing — an email can be read over a shoulder. No streaks, no guilt.
 */
import { hhmmToMinutes, minutesOfDay, toDateKey, weekdayOf } from "./dates";
import { isOnboarding } from "./onboarding";
import { currentAssessment } from "./assessments";
import type { ClientSummary } from "./summary";
import type { ClientDataSet, MentorSettings } from "./types";

export type ReminderKey =
  | "daily_commitment_reminder"
  | "evening_checkin_reminder"
  | "session_reminder"
  | "onboarding_reminder"
  | "weekly_assessment_reminder"
  | "mentor_morning_briefing";

export const REMINDER_KEYS: ReminderKey[] = [
  "daily_commitment_reminder",
  "evening_checkin_reminder",
  "session_reminder",
  "onboarding_reminder",
  "weekly_assessment_reminder",
  "mentor_morning_briefing",
];

export interface ReminderInfo {
  key: ReminderKey;
  audience: "client" | "mentor";
  /** What the admin page says it does. */
  description: string;
  /** Has a configurable local send time. */
  timed: boolean;
  defaultTime?: string;
}

export const REMINDERS: Record<ReminderKey, ReminderInfo> = {
  daily_commitment_reminder: {
    key: "daily_commitment_reminder",
    audience: "client",
    description: "Morning nudge with how many commitments are on today. Skipped on rest days and empty days.",
    timed: true,
    defaultTime: "07:00",
  },
  evening_checkin_reminder: {
    key: "evening_checkin_reminder",
    audience: "client",
    description: "Evening reminder to do the check-in. Only sent if they haven't checked in yet today.",
    timed: true,
    defaultTime: "19:30",
  },
  session_reminder: {
    key: "session_reminder",
    audience: "client",
    description: "Reminder about a scheduled mentorship session, about a day ahead.",
    timed: false,
  },
  onboarding_reminder: {
    key: "onboarding_reminder",
    audience: "client",
    description: "Daily nudge while someone has paid but hasn't finished onboarding.",
    timed: true,
    defaultTime: "09:00",
  },
  weekly_assessment_reminder: {
    key: "weekly_assessment_reminder",
    audience: "client",
    description: "Reminder when an assessment is open and due within two days, or overdue.",
    timed: true,
    defaultTime: "09:00",
  },
  mentor_morning_briefing: {
    key: "mentor_morning_briefing",
    audience: "mentor",
    description: "Your morning email: sessions today, missed check-ins, open support requests, unread messages. Working days only.",
    timed: false,
  },
};

/** Instant notifications fired by events (see src/server/notify.ts). */
export type EventKey = "event_new_message" | "event_portal_update" | "event_client_activity" | "event_commitment_reminder";
export const EVENT_KEYS: EventKey[] = ["event_new_message", "event_portal_update", "event_client_activity", "event_commitment_reminder"];
export const EVENT_INFO: Record<EventKey, { name: string; description: string }> = {
  event_new_message: { name: "New message", description: "When you or a client sends a direct message, the other person gets a push and a short email (at most one email per 30 minutes per conversation)." },
  event_portal_update: { name: "Plan updated", description: "When you change a client's commitments, goals, program week or shared notes, they get a heads-up (at most one every 2 hours)." },
  event_commitment_reminder: { name: "Commitment reminders", description: "A push notification at the time of a commitment that has a reminder set (by you or the client), if it isn't done yet. Once per commitment per day." },
  event_client_activity: { name: "Client activity", description: "You get notified when a client asks for a check-in, finishes an assessment, someone applies on the website, or a new client pays and enrolls." },
};
export type RuleKey = ReminderKey | EventKey;
export const ALL_RULE_KEYS: RuleKey[] = [...REMINDER_KEYS, ...EVENT_KEYS];

export interface RuleState {
  key: RuleKey;
  enabled: boolean;
  config: { time?: string; hoursBefore?: number };
}

export interface DueMessage {
  ruleKey: RuleKey;
  recipientId: string;
  /** Who it's for, for the admin history and preview label. */
  recipientName: string;
  idempotencyKey: string;
  subject: string;
  /** Plain-text body; the sender wraps it. */
  lines: string[];
  link: string;
  linkLabel: string;
}

/** Client emails only go out between these local times. */
export const QUIET_START = "21:00";
export const QUIET_END = "07:00";
/** A timed reminder still goes if the job runs up to this long after its time (missed runs catch up). */
export const CATCH_UP_MINUTES = 180;

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function ruleTime(rule: RuleState): string {
  const t = rule.config.time;
  return t && TIME_RE.test(t) ? t : ((REMINDERS as Record<string, ReminderInfo>)[rule.key]?.defaultTime ?? "09:00");
}

export function withinQuietHours(now: Date, timeZone: string): boolean {
  const m = minutesOfDay(now, timeZone);
  return m >= hhmmToMinutes(QUIET_START) || m < hhmmToMinutes(QUIET_END);
}

/** True when local time is at or past `hhmm`, and no more than the catch-up window past it. */
export function isDueAt(now: Date, timeZone: string, hhmm: string): boolean {
  const diff = minutesOfDay(now, timeZone) - hhmmToMinutes(hhmm);
  return diff >= 0 && diff < CATCH_UP_MINUTES;
}

export interface ClientInput {
  data: ClientDataSet;
  summary: ClientSummary;
}

function siteLink(base: string, path: string) {
  return `${base.replace(/\/$/, "")}${path}`;
}

/** Client reminders due at `now`. */
export function dueClientReminders(rules: RuleState[], clients: ClientInput[], now: Date, siteUrl: string): DueMessage[] {
  const on = new Map(rules.filter((r) => r.enabled && (REMINDERS as Record<string, ReminderInfo>)[r.key]?.audience === "client").map((r) => [r.key, r]));
  if (on.size === 0) return [];
  const out: DueMessage[] = [];

  for (const { data, summary: s } of clients) {
    if (data.clientProfile.reminderEmails === false) continue;
    const tz = data.profile.timezone;
    if (withinQuietHours(now, tz)) continue;
    const today = toDateKey(now, tz);
    const base = { recipientId: data.profile.id, recipientName: data.profile.fullName };
    const first = s.firstName;
    const onboarding = isOnboarding(data.onboarding);
    const active = data.enrollment?.status === "active" && !onboarding && s.status !== "paused" && s.status !== "graduated";

    const daily = on.get("daily_commitment_reminder");
    if (daily && active && s.todayScheduled > 0 && isDueAt(now, tz, ruleTime(daily))) {
      const n = s.todayScheduled;
      out.push({
        ...base,
        ruleKey: daily.key,
        idempotencyKey: `${daily.key}:${data.profile.id}:${today}`,
        subject: `Today: ${n} commitment${n === 1 ? "" : "s"}`,
        lines: [`Morning ${first},`, `You have ${n} commitment${n === 1 ? "" : "s"} on today. Open the app to see them and check them off as you go.`, "Built daily."],
        link: siteLink(siteUrl, "/client"),
        linkLabel: "See today",
      });
    }

    const evening = on.get("evening_checkin_reminder");
    const checkedInToday = data.checkins.some((c) => c.date === today);
    if (evening && active && !checkedInToday && isDueAt(now, tz, ruleTime(evening))) {
      out.push({
        ...base,
        ruleKey: evening.key,
        idempotencyKey: `${evening.key}:${data.profile.id}:${today}`,
        subject: "Two minutes: your evening check-in",
        lines: [`Hi ${first},`, "Take two minutes to close out the day: what went well, what got in the way, and tomorrow's focus.", "Your mentor reads every one."],
        link: siteLink(siteUrl, "/client#checkin"),
        linkLabel: "Do my check-in",
      });
    }

    const onboard = on.get("onboarding_reminder");
    if (onboard && onboarding && isDueAt(now, tz, ruleTime(onboard))) {
      out.push({
        ...base,
        ruleKey: onboard.key,
        idempotencyKey: `${onboard.key}:${data.profile.id}:${today}`,
        subject: "Finish setting up BUILT DAILY",
        lines: [`Hi ${first},`, "You're enrolled. Finish your onboarding so your mentor can build your first week with you.", "It picks up where you left off."],
        link: siteLink(siteUrl, "/onboarding"),
        linkLabel: "Continue onboarding",
      });
    }

    const assess = on.get("weekly_assessment_reminder");
    if (assess && !onboarding && isDueAt(now, tz, ruleTime(assess))) {
      const a = currentAssessment(data.assessments, today);
      if (a && a.daysUntilDue <= 2) {
        out.push({
          ...base,
          ruleKey: assess.key,
          idempotencyKey: `${assess.key}:${data.profile.id}:${a.id}:${today}`,
          subject: a.daysUntilDue < 0 ? "Your assessment is ready when you are" : "Your assessment is due soon",
          lines: [`Hi ${first},`, "Your progress assessment is open. It takes about five minutes and shapes your next session."],
          link: siteLink(siteUrl, `/client/assessment/${a.id}`),
          linkLabel: "Open assessment",
        });
      }
    }

    const session = on.get("session_reminder");
    if (session) {
      const hours = Math.min(Math.max(session.config.hoursBefore ?? 24, 1), 72);
      for (const ap of data.appointments) {
        if (ap.status !== "scheduled" || ap.clientId !== data.profile.id) continue;
        const until = (new Date(ap.startsAt).getTime() - now.getTime()) / 3_600_000;
        if (until <= 0 || until > hours) continue;
        // Too close to bother (an hour or less) — they already know.
        if (until <= 1) continue;
        const when = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", hour: "numeric", minute: "2-digit" }).format(new Date(ap.startsAt));
        out.push({
          ...base,
          ruleKey: session.key,
          idempotencyKey: `${session.key}:${ap.id}`,
          subject: `Your mentorship session: ${when}`,
          lines: [`Hi ${first},`, `Reminder: your session with your mentor is ${when}.`, ap.meetingUrl ? "The meeting link is in the app." : "Details are in the app."],
          link: siteLink(siteUrl, "/client/mentor"),
          linkLabel: "Session details",
        });
      }
    }
  }
  return out;
}

export interface MentorInput {
  id: string;
  name: string;
  settings: MentorSettings;
  clients: ClientSummary[];
}

/** The mentor's morning briefing, if due. Counts and first names only. */
export function dueMentorBriefing(rule: RuleState | undefined, mentor: MentorInput, now: Date, siteUrl: string): DueMessage | null {
  if (!rule?.enabled) return null;
  const { settings } = mentor;
  const tz = settings.timezone;
  const today = toDateKey(now, tz);
  const wd = weekdayOf(today);
  if (!settings.workingDays.includes(wd) || settings.unavailableDays.includes(wd)) return null;
  if (!isDueAt(now, tz, settings.morningReviewTime)) return null;

  const sessionsToday = mentor.clients
    .filter((c) => c.nextSession && toDateKey(c.nextSession.startsAt, tz) === today)
    .map((c) => `${c.firstName} at ${new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(c.nextSession!.startsAt))}`);
  const missed = mentor.clients.filter((c) => c.missedCheckinDays >= 2).map((c) => c.firstName);
  const support = mentor.clients.filter((c) => c.openSupportRequest).map((c) => c.firstName);
  const unread = mentor.clients.reduce((n, c) => n + c.unreadMessages, 0);
  const assessments = mentor.clients.filter((c) => c.overdueAssessment).map((c) => c.firstName);

  const list = (xs: string[]) => (xs.length ? xs.join(", ") : "none");
  return {
    ruleKey: rule.key,
    recipientId: mentor.id,
    recipientName: mentor.name,
    idempotencyKey: `${rule.key}:${mentor.id}:${today}`,
    subject: `Morning briefing: ${sessionsToday.length} session${sessionsToday.length === 1 ? "" : "s"}, ${support.length + missed.length} to follow up`,
    lines: [
      `Morning ${mentor.name.split(/\s+/)[0]},`,
      `Sessions today: ${list(sessionsToday)}.`,
      `Asked for a check-in from you: ${list(support)}.`,
      `Missed 2+ check-ins: ${list(missed)}.`,
      `Assessments overdue: ${list(assessments)}.`,
      `Unread messages: ${unread}.`,
    ],
    link: siteLink(siteUrl, "/mentor"),
    linkLabel: "Open the dashboard",
  };
}

export type DeliveryMode = "off" | "preview" | "live";
export function parseDeliveryMode(v: unknown): DeliveryMode {
  return v === "live" || v === "off" ? v : "preview";
}

// ---------------------------------------------------------------------------
// Instant notifications: who gets what, given the delivery mode
// ---------------------------------------------------------------------------

export interface Routing {
  push: boolean;
  /** Where the email goes: the recipient, the administrator (preview), or nowhere. */
  email: "recipient" | "admin" | null;
}

/** Client-bound notifications wait for Live; notifications to the mentor/admin always flow (unless Paused). */
export function routeNotification(mode: DeliveryMode, audience: "client" | "mentor"): Routing {
  if (mode === "off") return { push: false, email: null };
  if (audience === "mentor" || mode === "live") return { push: true, email: "recipient" };
  return { push: false, email: "admin" };
}

/** Time bucket for throttling: the same key within `minutes` collapses to one email. */
export function timeBucket(now: Date, minutes: number): string {
  return String(Math.floor(now.getTime() / (minutes * 60_000)));
}
