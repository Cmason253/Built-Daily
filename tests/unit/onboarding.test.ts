import { describe, expect, it } from "vitest";
import { hasConsent, type ConsentRecord } from "@/lib/domain/agreements";
import { formatTime } from "@/lib/domain/dates";
import { canOpenStep, onboardingProgress, sessionCount, sessionSlots, type BookingWindow } from "@/lib/domain/onboarding";

const W: BookingWindow = {
  mentorId: "m", timezone: "America/Los_Angeles", workingDays: [1, 2, 3, 4, 5], unavailableDays: [6],
  workdayStart: "09:00", workdayEnd: "11:00", sessionDurationMinutes: 45, bufferMinutes: 15,
};
// Monday 2027-01-04, 06:00 Pacific.
const NOW = new Date("2027-01-04T14:00:00Z");

describe("onboarding progress", () => {
  it("counts steps and finds the next one", () => {
    const p = onboardingProgress({ steps: { account: "x", agreement: "x" }, completedAt: null });
    expect(p).toMatchObject({ done: 2, total: 10, next: "privacy" });
  });
  it("only opens a step once every earlier step is done", () => {
    const o = { steps: { account: "x", agreement: "x" } };
    expect(canOpenStep(o, "privacy")).toBe(true);
    expect(canOpenStep(o, "personal")).toBe(false);
    expect(canOpenStep(o, "agreement")).toBe(true);
  });
});

describe("consent", () => {
  const rec = (p: Partial<ConsentRecord>): ConsentRecord => ({
    id: "1", userId: "c", consentType: "ai_processing", documentVersion: "v1", granted: true, grantedAt: "2027-01-01T00:00:00Z", revokedAt: null, source: "app", ...p,
  });
  it("uses the latest record and honours revocation", () => {
    expect(hasConsent([rec({})], "ai_processing")).toBe(true);
    expect(hasConsent([rec({}), rec({ granted: false, grantedAt: "2027-01-02T00:00:00Z" })], "ai_processing")).toBe(false);
    expect(hasConsent([rec({ revokedAt: "2027-01-03T00:00:00Z" })], "ai_processing")).toBe(false);
    expect(hasConsent([rec({})], "ai_processing", "v2")).toBe(false);
  });
});

describe("weekly session slots", () => {
  it("fits the series inside the program, between 1 and 8 sessions", () => {
    expect(sessionCount("2027-03-01", "2027-01-04")).toBe(8);
    expect(sessionCount("2027-01-20", "2027-01-04")).toBe(3);
    expect(sessionCount("2027-01-01", "2027-01-04")).toBe(1);
  });

  it("offers only working days, inside working hours, with at least 12h notice", () => {
    const slots = sessionSlots({ window: W, busy: [], now: NOW, programEnd: null, days: 7 });
    const days = new Set(slots.map((s) => s.day));
    expect(days.has("2027-01-04")).toBe(false); // today: under 12h notice
    expect(days.has("2027-01-09")).toBe(false); // Saturday
    expect(days.has("2027-01-10")).toBe(false); // Sunday
    expect([...days]).toEqual(["2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"]);
    const times = new Set(slots.map((s) => formatTime(s.startsAt, W.timezone)));
    expect([...times]).toEqual(["9:00 AM", "9:30 AM", "10:00 AM"]); // 10:30 + 45 min > 11:00
    expect(slots[0]!.series).toHaveLength(8);
  });

  it("drops a slot when ANY week of the series clashes, including the buffer", () => {
    // Busy 10:00–10:45 on Tuesday Jan 19 (third week of a Jan 5 series).
    const busy = [{ startsAt: "2027-01-19T18:00:00Z", endsAt: "2027-01-19T18:45:00Z" }];
    const tuesday = sessionSlots({ window: W, busy, now: NOW, programEnd: null, days: 3 })
      .filter((s) => s.day === "2027-01-05")
      .map((s) => formatTime(s.startsAt, W.timezone));
    // 9:00 ends 9:45, buffer to 9:45 → OK. 9:30 ends 10:15 → clash. 10:00 → clash.
    expect(tuesday).toEqual(["9:00 AM"]);
  });

  it("keeps the same local time across a DST change", () => {
    const now = new Date("2027-03-01T14:00:00Z"); // DST starts 2027-03-14 in the US
    const slot = sessionSlots({ window: W, busy: [], now, programEnd: null, days: 3 })[0]!;
    const local = slot.series.map((s) => formatTime(s, W.timezone));
    expect(new Set(local).size).toBe(1);
    expect(new Set(slot.series.map((s) => new Date(s).getUTCHours())).size).toBe(2);
  });
});
