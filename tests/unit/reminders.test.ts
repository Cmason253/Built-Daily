import { describe, expect, it } from "vitest";
import { DEMO_IDS, generateDemoDatabase } from "@/lib/demo/seed";
import { summarizeClient } from "@/lib/domain/summary";
import type { ClientDataSet, MentorSettings } from "@/lib/domain/types";
import { DEFAULT_PROGRAM_WEEKS } from "@/lib/domain/program";
import {
  dueClientReminders,
  dueMentorBriefing,
  isDueAt,
  parseDeliveryMode,
  withinQuietHours,
  type ReminderKey,
  type RuleState,
} from "@/lib/domain/reminders";

const SITE = "https://example.test";

function datasets(now: Date): ClientDataSet[] {
  const db = generateDemoDatabase(now);
  return db.clientProfiles.map((cp) => {
    const id = cp.clientId;
    const by = <T extends { clientId: string | null }>(r: T[]) => r.filter((x) => x.clientId === id);
    return {
      profile: db.profiles.find((p) => p.id === id)!, clientProfile: cp, mentorId: DEMO_IDS.mentor,
      enrollment: db.enrollments.find((e) => e.clientId === id) ?? null, programWeeks: DEFAULT_PROGRAM_WEEKS,
      habits: by(db.habits), completions: by(db.completions), restDays: by(db.restDays), checkins: by(db.checkins), assessments: by(db.assessments),
      goals: by(db.goals), appointments: by(db.appointments), notes: by(db.notes), messages: by(db.messages), workouts: by(db.workouts),
      lifestyle: by(db.lifestyle), onboarding: db.onboarding.find((o) => o.clientId === id) ?? null,
    };
  });
}

const rules = (...keys: ReminderKey[]): RuleState[] => keys.map((key) => ({ key, enabled: true, config: {} }));
const inputs = (now: Date, edit?: (d: ClientDataSet) => void) =>
  datasets(now).map((data) => {
    edit?.(data);
    return { data, summary: summarizeClient(data, now) };
  });

describe("reminder timing", () => {
  it("fires at or after the local time, within the catch-up window", () => {
    const tz = "America/Los_Angeles";
    expect(isDueAt(new Date("2026-12-14T15:00:00Z"), tz, "07:00")).toBe(true); // 7:00 PT
    expect(isDueAt(new Date("2026-12-14T14:59:00Z"), tz, "07:00")).toBe(false);
    expect(isDueAt(new Date("2026-12-14T17:59:00Z"), tz, "07:00")).toBe(true); // 9:59 PT
    expect(isDueAt(new Date("2026-12-14T18:00:00Z"), tz, "07:00")).toBe(false); // 3h later: too late
  });

  it("respects quiet hours in the client's own time zone", () => {
    expect(withinQuietHours(new Date("2026-12-15T05:30:00Z"), "America/Los_Angeles")).toBe(true); // 21:30 PT
    expect(withinQuietHours(new Date("2026-12-15T05:30:00Z"), "America/New_York")).toBe(true); // 00:30 ET
    expect(withinQuietHours(new Date("2026-12-14T20:00:00Z"), "America/Los_Angeles")).toBe(false); // noon PT
  });

  it("defaults the delivery mode to preview", () => {
    expect(parseDeliveryMode(undefined)).toBe("preview");
    expect(parseDeliveryMode("live")).toBe("live");
    expect(parseDeliveryMode("nonsense")).toBe("preview");
  });
});

describe("client reminders", () => {
  it("sends nothing when no rule is on", () => {
    const now = new Date("2026-12-14T15:10:00Z");
    expect(dueClientReminders([], inputs(now), now, SITE)).toEqual([]);
  });

  it("morning reminder: one per client with commitments, with a per-day idempotency key", () => {
    const now = new Date("2026-12-14T15:10:00Z"); // Monday 07:10 PT
    const due = dueClientReminders(rules("daily_commitment_reminder"), inputs(now), now, SITE);
    expect(due.length).toBeGreaterThan(0);
    const keys = due.map((d) => d.idempotencyKey);
    expect(new Set(keys).size).toBe(keys.length);
    for (const d of due) {
      expect(d.idempotencyKey).toMatch(/^daily_commitment_reminder:.+:2026-12-14$/);
      expect(d.link).toBe(`${SITE}/client`);
    }
  });

  it("skips clients who turned reminder emails off", () => {
    const now = new Date("2026-12-14T15:10:00Z");
    const due = dueClientReminders(rules("daily_commitment_reminder"), inputs(now, (d) => (d.clientProfile.reminderEmails = false)), now, SITE);
    expect(due).toEqual([]);
  });

  it("evening reminder only goes to people who haven't checked in today", () => {
    const now = new Date("2026-12-15T03:40:00Z"); // Monday 19:40 PT
    const all = dueClientReminders(rules("evening_checkin_reminder"), inputs(now), now, SITE);
    const checkedIn = inputs(now, (d) =>
      d.checkins.push({ id: `c-${d.profile.id}`, clientId: d.profile.id, date: "2026-12-14", wentWell: null, challenge: null, tomorrowFocus: null, notes: null, mentorCheckinRequested: false } as never),
    );
    expect(all.length).toBeGreaterThan(0);
    expect(dueClientReminders(rules("evening_checkin_reminder"), checkedIn, now, SITE)).toEqual([]);
  });

  it("never sends during quiet hours", () => {
    const now = new Date("2026-12-15T06:00:00Z"); // 22:00 PT
    const r: RuleState[] = [{ key: "evening_checkin_reminder", enabled: true, config: { time: "20:30" } }];
    expect(dueClientReminders(r, inputs(now), now, SITE)).toEqual([]);
  });

  it("session reminder keys on the appointment, so it sends once", () => {
    const now = new Date("2026-12-14T17:00:00Z");
    const data = inputs(now, (d) => {
      if (d.profile.id !== DEMO_IDS.marcus) return;
      d.appointments.push({ id: "appt-x", mentorId: DEMO_IDS.mentor, clientId: d.profile.id, kind: "mentorship", startsAt: "2026-12-15T17:00:00Z", endsAt: "2026-12-15T18:00:00Z", status: "scheduled", meetingUrl: null });
    });
    const due = dueClientReminders(rules("session_reminder"), data, now, SITE).filter((d) => d.recipientId === DEMO_IDS.marcus);
    expect(due.map((d) => d.idempotencyKey)).toContain("session_reminder:appt-x");
  });

  it("messages carry no check-in text, scores or notes", () => {
    const now = new Date("2026-12-14T15:10:00Z");
    const due = dueClientReminders(rules("daily_commitment_reminder", "weekly_assessment_reminder", "onboarding_reminder"), inputs(now), now, SITE);
    const text = due.flatMap((d) => [d.subject, ...d.lines]).join(" ").toLowerCase();
    expect(text).not.toMatch(/streak|failed|score|%/);
  });
});

describe("mentor briefing", () => {
  const settings: MentorSettings = {
    mentorId: DEMO_IDS.mentor, timezone: "America/Los_Angeles", workingDays: [1, 2, 3, 4, 5], unavailableDays: [6],
    morningReviewTime: "07:30", afternoonReviewTime: "16:30", weeklyPrepDay: 0, sessionDurationMinutes: 60, bufferMinutes: 15,
    workdayStart: "07:00", workdayEnd: "17:30",
  } as MentorSettings;
  const rule: RuleState = { key: "mentor_morning_briefing", enabled: true, config: {} };

  it("goes out on working days at the review time", () => {
    const now = new Date("2026-12-14T15:35:00Z"); // Monday 07:35 PT
    const m = dueMentorBriefing(rule, { id: DEMO_IDS.mentor, name: "Corey Mason", settings, clients: inputs(now).map((i) => i.summary) }, now, SITE);
    expect(m?.idempotencyKey).toBe(`mentor_morning_briefing:${DEMO_IDS.mentor}:2026-12-14`);
    expect(m?.lines.join(" ")).toContain("Missed 2+ check-ins");
  });

  it("skips unavailable days and disabled rules", () => {
    const sat = new Date("2026-12-19T15:35:00Z");
    const mentor = { id: DEMO_IDS.mentor, name: "Corey Mason", settings, clients: [] };
    expect(dueMentorBriefing(rule, mentor, sat, SITE)).toBeNull();
    expect(dueMentorBriefing({ ...rule, enabled: false }, mentor, new Date("2026-12-14T15:35:00Z"), SITE)).toBeNull();
  });
});

describe("instant notification routing", () => {
  it("client notifications wait for Live; the mentor always gets theirs unless paused", async () => {
    const { routeNotification } = await import("@/lib/domain/reminders");
    expect(routeNotification("off", "client")).toEqual({ push: false, email: null });
    expect(routeNotification("off", "mentor")).toEqual({ push: false, email: null });
    expect(routeNotification("preview", "client")).toEqual({ push: false, email: "admin" });
    expect(routeNotification("preview", "mentor")).toEqual({ push: true, email: "recipient" });
    expect(routeNotification("live", "client")).toEqual({ push: true, email: "recipient" });
  });

  it("throttle buckets collapse repeats inside the window", async () => {
    const { timeBucket } = await import("@/lib/domain/reminders");
    expect(timeBucket(new Date("2026-12-14T17:00:00Z"), 30)).toBe(timeBucket(new Date("2026-12-14T17:29:59Z"), 30));
    expect(timeBucket(new Date("2026-12-14T17:00:00Z"), 30)).not.toBe(timeBucket(new Date("2026-12-14T17:30:00Z"), 30));
  });
});
