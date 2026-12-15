import { describe, expect, it } from "vitest";
import {
  computeFunnel, groupByStage, isFollowUpDue, openPipelineValueCents, reorderColumn, stageChangeSummary,
  type Lead, type LeadActivity,
} from "@/lib/domain/crm";

const lead = (id: string, over: Partial<Lead> = {}): Lead => ({
  id, ownerId: "m", fullName: id, email: null, phone: null, occupation: null, isBusinessOwner: null, referralSource: null,
  primaryGoals: null, notes: null, stage: "new_lead", stagePosition: 0, discoverySessionAt: null, estimatedValueCents: 80000,
  nextFollowUpOn: null, convertedClientId: null, createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z", ...over,
});
const act = (leadId: string, kind: LeadActivity["kind"], summary = "x"): LeadActivity =>
  ({ id: `${leadId}-${kind}-${summary}`, leadId, actorId: "m", kind, summary, occurredAt: "2026-12-02T00:00:00Z" });

describe("CRM funnel", () => {
  it("counts each lead by the furthest stage it reached, including history", () => {
    const leads = [
      lead("a"),
      lead("b", { stage: "contacted" }),
      lead("c", { stage: "not_moving_forward" }), // lost after a discovery call
      lead("d", { stage: "enrolled" }),
      lead("e", { stage: "graduated" }),
    ];
    const activities = [act("c", "stage_change", stageChangeSummary("contacted", "discovery_completed")), act("a", "note")];
    const f = computeFunnel(leads, activities);
    expect(f).toMatchObject({ total: 5, contacted: 4, discovery: 3, enrolled: 2 });
    expect(f.leadToEnrolled).toBe(40);
    expect(f.discoveryToEnrolled).toBe(67);
  });

  it("a call or email counts as contacted; a note does not", () => {
    expect(computeFunnel([lead("a")], [act("a", "note")]).contacted).toBe(0);
    expect(computeFunnel([lead("a")], [act("a", "call")]).contacted).toBe(1);
  });

  it("an inbound message recorded by the system (no actor) doesn't count as contacted", () => {
    expect(computeFunnel([lead("a")], [{ ...act("a", "email"), actorId: null }]).contacted).toBe(0);
  });

  it("a converted client counts as enrolled even if the stage was changed later", () => {
    expect(computeFunnel([lead("a", { stage: "follow_up_required", convertedClientId: "c1" })], []).enrolled).toBe(1);
  });

  it("rates are null with no leads", () => {
    expect(computeFunnel([], [])).toMatchObject({ total: 0, leadToEnrolled: null, discoveryToEnrolled: null });
  });
});

describe("CRM follow-ups and value", () => {
  it("a follow-up is due on or after its date, only for open leads", () => {
    expect(isFollowUpDue({ nextFollowUpOn: "2026-12-15", stage: "contacted" }, "2026-12-15")).toBe(true);
    expect(isFollowUpDue({ nextFollowUpOn: "2026-12-16", stage: "contacted" }, "2026-12-15")).toBe(false);
    expect(isFollowUpDue({ nextFollowUpOn: "2026-12-01", stage: "enrolled" }, "2026-12-15")).toBe(false);
    expect(isFollowUpDue({ nextFollowUpOn: null, stage: "contacted" }, "2026-12-15")).toBe(false);
  });

  it("open pipeline value excludes enrolled, graduated and lost leads", () => {
    const leads = [lead("a"), lead("b", { stage: "enrolled" }), lead("c", { stage: "not_moving_forward" }), lead("d", { stage: "payment_pending", estimatedValueCents: 88000 })];
    expect(openPipelineValueCents(leads)).toBe(168000);
  });
});

describe("CRM board ordering", () => {
  it("groups by stage, ordered by position then newest", () => {
    const g = groupByStage([lead("a", { stagePosition: 2 }), lead("b", { stagePosition: 1 }), lead("c", { stage: "contacted" })]);
    expect(g.new_lead.map((l) => l.id)).toEqual(["b", "a"]);
    expect(g.contacted.map((l) => l.id)).toEqual(["c"]);
    expect(g.enrolled).toEqual([]);
  });

  it("places a moved card above the drop target, or at the end", () => {
    expect(reorderColumn(["a", "b", "c"], "x", "b")).toEqual(["a", "x", "b", "c"]);
    expect(reorderColumn(["a", "b", "c"], "x", null)).toEqual(["a", "b", "c", "x"]);
    expect(reorderColumn(["a", "b", "c"], "c", "a")).toEqual(["c", "a", "b"]);
    expect(reorderColumn(["a", "b"], "x", "missing")).toEqual(["a", "b", "x"]);
  });
});
