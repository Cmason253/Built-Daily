import type { DateKey } from "./dates";

/** Sales pipeline (CRM). Pure functions only: stage metadata, funnel math and follow-up rules. */

export const LEAD_STAGES = [
  { key: "new_lead", label: "New lead", open: true },
  { key: "contacted", label: "Contacted", open: true },
  { key: "discovery_booked", label: "Discovery booked", open: true },
  { key: "discovery_completed", label: "Discovery completed", open: true },
  { key: "mentorship_offered", label: "Mentorship offered", open: true },
  { key: "payment_pending", label: "Payment pending", open: true },
  { key: "follow_up_required", label: "Follow-up required", open: true },
  { key: "enrolled", label: "Enrolled", open: false },
  { key: "renewal_offered", label: "Renewal offered", open: true },
  { key: "graduated", label: "Graduated", open: false },
  { key: "not_moving_forward", label: "Not moving forward", open: false },
] as const;

export type LeadStage = (typeof LEAD_STAGES)[number]["key"];
export const LEAD_STAGE_KEYS = LEAD_STAGES.map((s) => s.key) as [LeadStage, ...LeadStage[]];
export const stageLabel = (s: string) => LEAD_STAGES.find((x) => x.key === s)?.label ?? s;
export const isOpenStage = (s: string) => LEAD_STAGES.find((x) => x.key === s)?.open ?? false;

export const ACTIVITY_KINDS = ["note", "call", "email", "sms", "meeting"] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number] | "stage_change" | "payment";
export const ACTIVITY_LABELS: Record<ActivityKind, string> = {
  note: "Note", call: "Call", email: "Email", sms: "Text", meeting: "Meeting", stage_change: "Stage", payment: "Payment",
};

export interface Lead {
  id: string;
  ownerId: string | null;
  fullName: string;
  email: string | null;
  phone: string | null;
  occupation: string | null;
  isBusinessOwner: boolean | null;
  referralSource: string | null;
  primaryGoals: string | null;
  notes: string | null;
  stage: LeadStage;
  stagePosition: number;
  discoverySessionAt: string | null;
  estimatedValueCents: number | null;
  nextFollowUpOn: DateKey | null;
  convertedClientId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LeadActivity {
  id: string;
  leadId: string;
  actorId: string | null;
  kind: ActivityKind;
  summary: string;
  occurredAt: string;
}

/** Stage-change activities record the destination stage in a fixed format so the funnel can read history. */
export const stageChangeSummary = (from: string, to: string) => `Stage: ${stageLabel(from)} → ${stageLabel(to)}`;

/** How far along a stage is, for "did this lead ever reach X". Side stages don't count as progress. */
const RANK: Partial<Record<LeadStage, number>> = {
  new_lead: 0, contacted: 1, discovery_booked: 2, discovery_completed: 3, mentorship_offered: 4,
  payment_pending: 5, enrolled: 6, renewal_offered: 7, graduated: 7,
};

function furthestRank(lead: Lead, activities: LeadActivity[]): number {
  let best = RANK[lead.stage] ?? 0;
  if (lead.convertedClientId) best = Math.max(best, RANK.enrolled!);
  // A lead parked in follow-up / not-moving-forward was at least contacted.
  if (lead.stage === "follow_up_required" || lead.stage === "not_moving_forward") best = Math.max(best, RANK.contacted!);
  for (const a of activities) {
    if (a.leadId !== lead.id) continue;
    if (a.kind === "stage_change") {
      const to = a.summary.split("→")[1]?.trim();
      const stage = LEAD_STAGES.find((s) => s.label === to)?.key;
      if (stage && RANK[stage] !== undefined) best = Math.max(best, RANK[stage]!);
    } else if (a.actorId && (a.kind === "call" || a.kind === "email" || a.kind === "sms" || a.kind === "meeting")) {
      // Only outreach someone on the team logged; system-recorded inbound messages don't count.
      best = Math.max(best, RANK.contacted!);
    }
  }
  return best;
}

export interface Funnel {
  total: number;
  contacted: number;
  discovery: number;
  enrolled: number;
  /** Percentages, or null when the denominator is zero. */
  leadToDiscovery: number | null;
  discoveryToEnrolled: number | null;
  leadToEnrolled: number | null;
}

const pct = (n: number, d: number) => (d === 0 ? null : Math.round((n / d) * 100));

export function computeFunnel(leads: Lead[], activities: LeadActivity[]): Funnel {
  const ranks = leads.map((l) => furthestRank(l, activities));
  const total = leads.length;
  const contacted = ranks.filter((r) => r >= RANK.contacted!).length;
  const discovery = ranks.filter((r) => r >= RANK.discovery_booked!).length;
  const enrolled = ranks.filter((r) => r >= RANK.enrolled!).length;
  return {
    total, contacted, discovery, enrolled,
    leadToDiscovery: pct(discovery, total),
    discoveryToEnrolled: pct(enrolled, discovery),
    leadToEnrolled: pct(enrolled, total),
  };
}

export const isFollowUpDue = (lead: Pick<Lead, "nextFollowUpOn" | "stage">, today: DateKey) =>
  !!lead.nextFollowUpOn && lead.nextFollowUpOn <= today && isOpenStage(lead.stage);

/** Estimated value of leads still in play (not enrolled, graduated or lost). */
export const openPipelineValueCents = (leads: Lead[]) =>
  leads.filter((l) => isOpenStage(l.stage)).reduce((sum, l) => sum + (l.estimatedValueCents ?? 0), 0);

/** Board columns: each stage's leads in board order (position, then newest first). */
export function groupByStage(leads: Lead[]): Record<LeadStage, Lead[]> {
  const out = Object.fromEntries(LEAD_STAGE_KEYS.map((k) => [k, [] as Lead[]])) as Record<LeadStage, Lead[]>;
  for (const l of leads) (out[l.stage] ?? out.new_lead).push(l);
  for (const k of LEAD_STAGE_KEYS) out[k].sort((a, b) => a.stagePosition - b.stagePosition || b.createdAt.localeCompare(a.createdAt));
  return out;
}

/**
 * Where a moved lead lands: the target column's ids in their new order. `beforeId` is the card it was
 * dropped above, or null for the end of the column.
 */
export function reorderColumn(columnIds: string[], movedId: string, beforeId: string | null): string[] {
  const rest = columnIds.filter((id) => id !== movedId);
  const at = beforeId ? rest.indexOf(beforeId) : -1;
  if (at === -1) return [...rest, movedId];
  return [...rest.slice(0, at), movedId, ...rest.slice(at)];
}

export const formatCents = (c: number) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
