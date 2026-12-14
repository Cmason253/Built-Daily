import { describe, expect, it } from "vitest";
import { assessmentSchedule, compareAssessments, currentAssessment, isAssessmentOpen, isComplete } from "@/lib/domain/assessments";
import { ASSESSMENT_AREAS, type Assessment, type AssessmentArea } from "@/lib/domain/types";

const all = (n: number) => Object.fromEntries(ASSESSMENT_AREAS.map((a) => [a.key, n])) as Record<AssessmentArea, number>;
const A = (p: Partial<Assessment>): Assessment => ({ id: p.kind ?? "x", clientId: "c", kind: "onboarding", dueDate: "2027-01-04", completedAt: null, scores: {}, ...p });

describe("self-assessment schedule", () => {
  it("baseline at start, week 4 on day 25, week 8 on day 55", () => {
    expect(assessmentSchedule("2027-01-04")).toEqual([
      { kind: "onboarding", dueDate: "2027-01-04" },
      { kind: "week_4", dueDate: "2027-01-28" },
      { kind: "week_8", dueDate: "2027-02-27" },
    ]);
  });

  it("baseline opens immediately; later ones open 3 days before they're due and stay open", () => {
    expect(isAssessmentOpen(A({ kind: "onboarding", dueDate: "2027-01-10" }), "2027-01-01")).toBe(true);
    const w4 = A({ kind: "week_4", dueDate: "2027-01-28" });
    expect(isAssessmentOpen(w4, "2027-01-24")).toBe(false);
    expect(isAssessmentOpen(w4, "2027-01-25")).toBe(true);
    expect(isAssessmentOpen(w4, "2027-02-10")).toBe(true); // overdue is still open
    expect(isAssessmentOpen({ ...w4, completedAt: "2027-01-27T00:00:00Z" }, "2027-01-28")).toBe(false);
  });

  it("current assessment is the earliest open one", () => {
    const list = [A({ kind: "week_8", dueDate: "2027-02-27" }), A({ kind: "week_4", dueDate: "2027-01-28" }), A({ kind: "onboarding", completedAt: "x", scores: all(5) })];
    expect(currentAssessment(list, "2027-01-26")).toMatchObject({ kind: "week_4", daysUntilDue: 2 });
    expect(currentAssessment(list, "2027-01-10")).toBeNull();
  });

  it("requires all eight whole-number ratings between 1 and 10", () => {
    expect(isComplete(all(7))).toBe(true);
    expect(isComplete({ ...all(7), selfConfidence: 11 })).toBe(false);
    expect(isComplete({ ...all(7), selfConfidence: 6.5 })).toBe(false);
    const { personalDirection: _, ...seven } = all(7);
    void _;
    expect(isComplete(seven)).toBe(false);
  });
});

describe("comparison", () => {
  it("shows change from baseline to the latest submitted assessment, with no interpretation", () => {
    const c = compareAssessments([
      A({ kind: "onboarding", completedAt: "x", scores: all(4) }),
      A({ kind: "week_4", completedAt: "y", scores: { ...all(6), workLifeBalance: 3 } }),
      A({ kind: "week_8", completedAt: null }),
    ]);
    expect(c.series.map((s) => s.label)).toEqual(["Baseline", "Week 4"]);
    expect(c.latestKind).toBe("week_4");
    expect(c.rows.find((r) => r.key === "selfConfidence")).toMatchObject({ onboarding: 4, week4: 6, week8: null, change: 2 });
    expect(c.rows.find((r) => r.key === "workLifeBalance")!.change).toBe(-1);
    expect(c.averages).toEqual({ onboarding: 4, week4: 5.6, week8: null });
    expect(Object.keys(c)).not.toContain("risk");
  });

  it("has no change column with only a baseline", () => {
    const c = compareAssessments([A({ kind: "onboarding", completedAt: "x", scores: all(4) })]);
    expect(c.rows.every((r) => r.change === null)).toBe(true);
  });
});
