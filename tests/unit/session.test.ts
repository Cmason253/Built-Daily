import { describe, expect, it } from "vitest";
import { draftSessionSummary, pickSessionAppointment, segmentAt, SESSION_TOTAL_MINUTES } from "@/lib/domain/session";
import type { Appointment, CoachingSession } from "@/lib/domain/types";

const base = {
  firstName: "Marcus", weekNumber: 6, weekTitle: "Balance and Sustainability", completion7d: 82,
  pillars: [{ label: "Mind", pct: 90 }, { label: "Body", pct: 70 }, { label: "Purpose", pct: null }],
  newCommitments: [], goals: [], nextSessionLabel: "Wednesday, Dec 23, 2:00 PM", mentorFirstName: "Corey",
};

describe("session summary draft", () => {
  it("never includes private notes", () => {
    const draft = draftSessionSummary({
      ...base,
      clientNotes: [
        { visibility: "summary", body: "Agreed: Luis owns Monday scheduling." },
        { visibility: "private", body: "PRIVATE: watch for burnout signals at home." },
      ],
    });
    expect(draft).toContain("Luis owns Monday scheduling");
    expect(draft).not.toContain("PRIVATE");
    expect(draft).not.toContain("burnout");
  });

  it("reports numbers, skips missing pillars, and signs off", () => {
    const draft = draftSessionSummary({ ...base, clientNotes: [] });
    expect(draft).toContain("82% of scheduled commitments");
    expect(draft).toContain("Mind 90%");
    expect(draft).not.toContain("Purpose");
    expect(draft).toContain("Next session: Wednesday, Dec 23, 2:00 PM.");
    expect(draft.trim().endsWith("Corey")).toBe(true);
  });
});

describe("session timer", () => {
  it("walks through the five parts and flags overtime", () => {
    expect(SESSION_TOTAL_MINUTES).toBe(45);
    expect(segmentAt(0).index).toBe(0);
    expect(segmentAt(5 * 60_000).index).toBe(1);
    expect(segmentAt(44 * 60_000)).toMatchObject({ index: 4, overtime: false });
    expect(segmentAt(46 * 60_000)).toMatchObject({ index: 4, overtime: true });
  });
});

describe("which appointment the workspace opens", () => {
  const now = new Date("2026-12-14T18:00:00Z");
  const appt = (id: string, startsAt: string, status: Appointment["status"] = "scheduled"): Appointment => ({
    id, mentorId: "m", clientId: "c", kind: "mentorship", startsAt, endsAt: new Date(new Date(startsAt).getTime() + 45 * 60_000).toISOString(), status, meetingUrl: null,
  });
  const session = (appointmentId: string, patch: Partial<CoachingSession>): CoachingSession => ({
    id: `s-${appointmentId}`, clientId: "c", mentorId: "m", appointmentId, weekNumber: 1, status: "completed", startedAt: null, completedAt: null,
    loggedMinutes: null, summaryDraft: null, summaryApprovedAt: null, summarySentAt: null, ...patch,
  });

  it("prefers today's call over next week's", () => {
    const a = pickSessionAppointment([appt("next", "2026-12-21T18:00:00Z"), appt("today", "2026-12-14T19:00:00Z")], [], now);
    expect(a?.id).toBe("today");
  });

  it("stays on a completed call until its summary is approved", () => {
    const appts = [appt("done", "2026-12-14T16:00:00Z", "completed"), appt("next", "2026-12-21T18:00:00Z")];
    expect(pickSessionAppointment(appts, [session("done", {})], now)?.id).toBe("done");
    expect(pickSessionAppointment(appts, [session("done", { summaryApprovedAt: "2026-12-14T17:00:00Z" })], now)?.id).toBe("next");
    // Just finished: keep showing it.
    expect(pickSessionAppointment(appts, [session("done", { completedAt: "2026-12-14T16:50:00Z", summaryApprovedAt: "2026-12-14T17:00:00Z" })], now)?.id).toBe("done");
  });
});
