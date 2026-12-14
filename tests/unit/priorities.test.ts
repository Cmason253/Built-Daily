import { describe, expect, it } from "vitest";
import { DEMO_IDS, generateDemoDatabase } from "@/lib/demo/seed";
import { buildPriorityQueue, snoozeUntil } from "@/lib/domain/priorities";
import { summarizeClient } from "@/lib/domain/summary";
import type { ClientDataSet } from "@/lib/domain/types";
import { DEFAULT_PROGRAM_WEEKS } from "@/lib/domain/program";

const NOW = new Date("2026-12-14T17:00:00Z"); // Monday 9:00 AM Los Angeles

function datasets(now = NOW): ClientDataSet[] {
  const db = generateDemoDatabase(now);
  // Active clients only: the new enrollee still in onboarding is excluded, as on the Command Center.
  const onboarding = new Set(db.onboarding.filter((o) => !o.completedAt).map((o) => o.clientId));
  return db.clientProfiles.filter((cp) => !onboarding.has(cp.clientId)).map((cp) => {
    const id = cp.clientId;
    const by = <T extends { clientId: string | null }>(r: T[]) => r.filter((x) => x.clientId === id);
    return {
      profile: db.profiles.find((p) => p.id === id)!, clientProfile: cp, mentorId: DEMO_IDS.mentor,
      enrollment: db.enrollments.find((e) => e.clientId === id)!, programWeeks: DEFAULT_PROGRAM_WEEKS,
      habits: by(db.habits), completions: by(db.completions), restDays: by(db.restDays), checkins: by(db.checkins), assessments: by(db.assessments),
      goals: by(db.goals), appointments: by(db.appointments), notes: by(db.notes), messages: by(db.messages), workouts: by(db.workouts),
      lifestyle: by(db.lifestyle), payments: by(db.payments),
    };
  });
}

function queue(opts: Partial<Parameters<typeof buildPriorityQueue>[0]> = {}) {
  const clients = datasets().map((d) => summarizeClient(d, NOW));
  const db = generateDemoDatabase(NOW);
  return buildPriorityQueue({ clients, actions: [], tasks: db.mentorTasks, now: NOW, mentorTimezone: "America/Los_Angeles", includePayments: true, ...opts });
}

const has = (q: ReturnType<typeof queue>, clientId: string, trigger: string) => q.items.some((i) => i.clientId === clientId && i.trigger === trigger);

describe("priority queue", () => {
  it("demo data produces one realistic scenario per client", () => {
    const q = queue();
    expect(has(q, DEMO_IDS.danielle, "support_request")).toBe(true);
    expect(has(q, DEMO_IDS.james, "missed_checkins")).toBe(true);
    expect(has(q, DEMO_IDS.james, "missed_workout")).toBe(true);
    expect(has(q, DEMO_IDS.priya, "overdue_assessment")).toBe(true);
    expect(has(q, DEMO_IDS.tom, "graduation_approaching")).toBe(true);
    expect(has(q, DEMO_IDS.tom, "outstanding_payment")).toBe(true);
    expect(has(q, DEMO_IDS.marcus, "manual")).toBe(true);
  });
  it("sorts high before medium before low", () => {
    const ranks = queue().items.map((i) => ({ high: 0, medium: 1, low: 2 })[i.level]);
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
  });
  it("hides completed and active snoozes, honors level overrides", () => {
    const first = queue().items.find((i) => i.trigger === "missed_checkins")!;
    const support = queue().items.find((i) => i.trigger === "support_request")!;
    const q = queue({
      actions: [
        { mentorId: DEMO_IDS.mentor, clientId: first.clientId, priorityKey: first.key, status: "completed", snoozedUntil: null, levelOverride: null, updatedAt: "" },
        { mentorId: DEMO_IDS.mentor, clientId: support.clientId, priorityKey: support.key, status: null, snoozedUntil: null, levelOverride: "low", updatedAt: "" },
      ],
    });
    expect(q.items.find((i) => i.key === first.key)).toBeUndefined();
    expect(q.hiddenCount.completed).toBe(1);
    expect(q.items.find((i) => i.key === support.key)).toMatchObject({ level: "low", overridden: true });

    const snoozed = queue({ actions: [{ mentorId: DEMO_IDS.mentor, clientId: first.clientId, priorityKey: first.key, status: "snoozed", snoozedUntil: new Date(NOW.getTime() + 3_600_000).toISOString(), levelOverride: null, updatedAt: "" }] });
    expect(snoozed.items.find((i) => i.key === first.key)).toBeUndefined();
    const expired = queue({ actions: [{ mentorId: DEMO_IDS.mentor, clientId: first.clientId, priorityKey: first.key, status: "snoozed", snoozedUntil: new Date(NOW.getTime() - 1000).toISOString(), levelOverride: null, updatedAt: "" }] });
    expect(expired.items.find((i) => i.key === first.key)).toBeDefined();
  });
  it("omits payment items for non-administrators", () => {
    expect(queue({ includePayments: false }).items.some((i) => i.trigger === "outstanding_payment")).toBe(false);
  });
  it("skips paused and graduated clients", () => {
    const clients = datasets().map((d) => ({ ...summarizeClient(d, NOW), status: "paused" as const }));
    expect(buildPriorityQueue({ clients, actions: [], tasks: [], now: NOW, mentorTimezone: "America/Los_Angeles", includePayments: true }).items).toHaveLength(0);
  });
  it("never uses clinical or diagnostic language", () => {
    const text = queue().items.map((i) => `${i.reason} ${i.recommendedAction} ${i.label}`).join(" ").toLowerCase();
    for (const w of ["depress", "anxiety", "risk", "suicid", "mental health", "diagnos", "disorder", "crisis"]) expect(text).not.toContain(w);
  });
  it("snooze presets land on the mentor's review times", () => {
    const s = { morningReviewTime: "07:30", afternoonReviewTime: "16:30", workingDays: [1, 2, 3, 4, 5] };
    const MON = new Date("2026-12-14T17:00:00Z");
    expect(snoozeUntil("afternoon", MON, "America/Los_Angeles", s, "2026-12-14").toISOString()).toBe("2026-12-15T00:30:00.000Z");
    expect(snoozeUntil("tomorrow", MON, "America/Los_Angeles", s, "2026-12-14").toISOString()).toBe("2026-12-15T15:30:00.000Z");
    // Friday → skips Saturday/Sunday to Monday
    expect(snoozeUntil("tomorrow", new Date("2026-12-18T17:00:00Z"), "America/Los_Angeles", s, "2026-12-18").toISOString()).toBe("2026-12-21T15:30:00.000Z");
  });
});

describe("demo seed", () => {
  it("has five active fictional clients at different program stages plus one in onboarding, deterministically", () => {
    const a = generateDemoDatabase(NOW);
    const b = generateDemoDatabase(NOW);
    expect(a.clientProfiles).toHaveLength(6);
    expect(a.onboarding.filter((o) => !o.completedAt).map((o) => o.clientId)).toEqual([DEMO_IDS.alex]);
    expect(datasets()).toHaveLength(5);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const weeks = datasets().map((d) => summarizeClient(d, NOW).position!.week).sort();
    expect(weeks).toEqual([2, 3, 4, 6, 8]);
    expect(a.profiles.every((p) => p.email.endsWith("@demo.builtdaily.test"))).toBe(true);
  });
});
