import "server-only";
import { notFound } from "next/navigation";
import type { Viewer } from "../auth/viewer";
import { getNow } from "../config/env";
import { getCrmStore } from "../crm/store";
import { toDateKey, type DateKey } from "../domain/dates";
import {
  computeFunnel, groupByStage, isFollowUpDue, openPipelineValueCents,
  type Funnel, type Lead, type LeadActivity, type LeadStage,
} from "../domain/crm";

/** CRM view models. Staff only; RLS limits mentors to leads they own and gives the administrator all. */

export interface PipelineCard extends Lead {
  followUpDue: boolean;
  lastActivity: { kind: LeadActivity["kind"]; occurredAt: string } | null;
}

export interface PipelineView {
  today: DateKey;
  columns: Record<LeadStage, PipelineCard[]>;
  funnel: Funnel;
  openCount: number;
  followUpsDue: PipelineCard[];
  openValueCents: number;
}

const todayFor = (viewer: Viewer) => toDateKey(getNow(), viewer.profile.timezone);

export async function loadPipeline(viewer: Viewer): Promise<PipelineView> {
  if (!viewer.isStaff) notFound();
  const store = await getCrmStore({ id: viewer.id, isAdmin: viewer.isAdmin });
  const [leads, activities] = await Promise.all([store.listLeads(), store.listActivities()]);
  const today = todayFor(viewer);
  const latest = new Map<string, LeadActivity>();
  for (const a of activities) if (a.kind !== "stage_change" && !latest.has(a.leadId)) latest.set(a.leadId, a); // newest first
  const grouped = groupByStage(leads);
  const columns = Object.fromEntries(
    Object.entries(grouped).map(([stage, list]) => [stage, list.map((l): PipelineCard => {
      const a = latest.get(l.id);
      return { ...l, followUpDue: isFollowUpDue(l, today), lastActivity: a ? { kind: a.kind, occurredAt: a.occurredAt } : null };
    })]),
  ) as Record<LeadStage, PipelineCard[]>;
  const all = Object.values(columns).flat();
  return {
    today,
    columns,
    funnel: computeFunnel(leads, activities),
    openCount: all.filter((l) => l.stage !== "enrolled" && l.stage !== "graduated" && l.stage !== "not_moving_forward").length,
    followUpsDue: all.filter((l) => l.followUpDue).sort((a, b) => (a.nextFollowUpOn ?? "").localeCompare(b.nextFollowUpOn ?? "")),
    openValueCents: openPipelineValueCents(leads),
  };
}

export interface LeadDetailView {
  lead: Lead;
  activities: LeadActivity[];
  today: DateKey;
  followUpDue: boolean;
}

/** One lead. Missing and not-permitted look the same (notFound). */
export async function loadLead(viewer: Viewer, leadId: string): Promise<LeadDetailView> {
  if (!viewer.isStaff) notFound();
  const store = await getCrmStore({ id: viewer.id, isAdmin: viewer.isAdmin });
  const lead = await store.getLead(leadId);
  if (!lead) notFound();
  const today = todayFor(viewer);
  return { lead, activities: await store.listActivities([lead.id]), today, followUpDue: isFollowUpDue(lead, today) };
}

/** Command Center hook: how many leads need a follow-up today. */
export async function countLeadFollowUpsDue(viewer: Viewer): Promise<number> {
  if (!viewer.isStaff) return 0;
  const store = await getCrmStore({ id: viewer.id, isAdmin: viewer.isAdmin });
  const today = todayFor(viewer);
  return (await store.listLeads()).filter((l) => isFollowUpDue(l, today)).length;
}
