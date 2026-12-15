import "server-only";
import { randomUUID } from "node:crypto";
import { dataMode, getNow } from "../config/env";
import type { DemoLead } from "../demo/seed";
import { demoDb } from "../repo/demo";
import { createSupabaseServerClient } from "../supabase/server";
import { LEAD_STAGE_KEYS, type ActivityKind, type Lead, type LeadActivity, type LeadStage } from "../domain/crm";

/**
 * CRM data access. The Supabase implementation runs as the signed-in user, so Row Level Security
 * (migration 5: admins see every lead, mentors only leads they own) is the final word. The demo
 * implementation mirrors that rule in code. The DAL (src/lib/dal/crm.ts) checks staff access first.
 */

/** The lead doesn't exist or this viewer may not see it (callers show "not found" either way). */
export class LeadNotFoundError extends Error {}

export interface CrmActor { id: string; isAdmin: boolean }

export type LeadFields = Pick<Lead,
  "fullName" | "email" | "phone" | "occupation" | "isBusinessOwner" | "referralSource" | "primaryGoals" | "notes"
  | "discoverySessionAt" | "estimatedValueCents" | "nextFollowUpOn">;

export interface CrmStore {
  listLeads(): Promise<Lead[]>;
  listActivities(leadIds?: string[]): Promise<LeadActivity[]>;
  getLead(id: string): Promise<Lead | null>;
  createLead(fields: LeadFields & { stage: LeadStage }): Promise<string>;
  updateLead(id: string, fields: LeadFields): Promise<void>;
  /** Moves a lead to `stage` and rewrites that column's order to `columnOrder` (ids, top to bottom). */
  moveLead(id: string, stage: LeadStage, columnOrder: string[]): Promise<void>;
  addActivity(leadId: string, kind: ActivityKind, summary: string): Promise<void>;
  deleteLead(id: string): Promise<void>;
}

export async function getCrmStore(actor: CrmActor): Promise<CrmStore> {
  return dataMode() === "supabase" ? supabaseCrmStore(actor) : demoCrmStore(actor);
}

/* ---------------------------------- demo ---------------------------------- */

function normalize(l: DemoLead): Lead {
  return {
    id: l.id, ownerId: l.ownerId ?? null, fullName: l.fullName, email: l.email, phone: l.phone,
    occupation: l.occupation ?? null, isBusinessOwner: l.isBusinessOwner ?? null, referralSource: l.referralSource ?? null,
    primaryGoals: l.primaryGoals ?? null, notes: l.notes ?? null,
    stage: (LEAD_STAGE_KEYS as readonly string[]).includes(l.stage) ? (l.stage as LeadStage) : "new_lead",
    stagePosition: l.stagePosition ?? 0, discoverySessionAt: l.discoverySessionAt ?? null,
    estimatedValueCents: l.estimatedValueCents ?? null, nextFollowUpOn: l.nextFollowUpOn ?? null,
    convertedClientId: l.convertedClientId, createdAt: l.createdAt, updatedAt: l.updatedAt ?? l.createdAt,
  };
}

function demoCrmStore(actor: CrmActor): CrmStore {
  const db = demoDb();
  // Same rule as the leads_access policy: admin sees all; other staff see leads they own.
  const visible = (l: DemoLead) => actor.isAdmin || l.ownerId === actor.id;
  const find = (id: string) => {
    const l = db.leads.find((x) => x.id === id);
    return l && visible(l) ? l : null;
  };
  const must = (id: string) => {
    const l = find(id);
    if (!l) throw new LeadNotFoundError();
    return l;
  };
  const now = () => getNow().toISOString();
  return {
    async listLeads() { return db.leads.filter(visible).map(normalize); },
    async listActivities(leadIds) {
      const ids = new Set((leadIds ?? db.leads.filter(visible).map((l) => l.id)).filter((id) => find(id)));
      return db.leadActivities.filter((a) => ids.has(a.leadId)).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
    },
    async getLead(id) { const l = find(id); return l ? normalize(l) : null; },
    async createLead(f) {
      const id = randomUUID();
      const position = Math.min(0, ...db.leads.filter((l) => l.stage === f.stage).map((l) => l.stagePosition ?? 0)) - 1;
      db.leads.push({ id, ownerId: actor.id, ...f, stagePosition: position, convertedClientId: null, createdAt: now(), updatedAt: now() });
      return id;
    },
    async updateLead(id, f) { Object.assign(must(id), f, { updatedAt: now() }); },
    async moveLead(id, stage, order) {
      Object.assign(must(id), { stage, updatedAt: now() });
      order.forEach((lid, i) => { const l = find(lid); if (l) l.stagePosition = i; });
    },
    async addActivity(leadId, kind, summary) {
      must(leadId);
      db.leadActivities.push({ id: randomUUID(), leadId, actorId: actor.id, kind, summary, occurredAt: now() });
    },
    async deleteLead(id) {
      must(id);
      db.leads = db.leads.filter((l) => l.id !== id);
      db.leadActivities = db.leadActivities.filter((a) => a.leadId !== id);
    },
  };
}

/* -------------------------------- supabase -------------------------------- */

type Err = { message: string; code?: string } | null;
function ok<T>(r: { data: T; error: Err }, what: string): T {
  if (r.error) throw new Error(`${what} failed (${r.error.code ?? "db"})`); // never include row data
  return r.data;
}

const COLS = "id, owner_id, full_name, email, phone, occupation, is_business_owner, referral_source, primary_goals, notes, stage, stage_position, discovery_session_at, estimated_value_cents, next_follow_up_on, converted_client_id, created_at, updated_at";

/* eslint-disable @typescript-eslint/no-explicit-any */
const toLead = (r: any): Lead => ({
  id: r.id, ownerId: r.owner_id, fullName: r.full_name, email: r.email, phone: r.phone, occupation: r.occupation,
  isBusinessOwner: r.is_business_owner, referralSource: r.referral_source, primaryGoals: r.primary_goals, notes: r.notes,
  stage: r.stage, stagePosition: r.stage_position, discoverySessionAt: r.discovery_session_at,
  estimatedValueCents: r.estimated_value_cents, nextFollowUpOn: r.next_follow_up_on, convertedClientId: r.converted_client_id,
  createdAt: r.created_at, updatedAt: r.updated_at,
});
const toActivity = (r: any): LeadActivity => ({
  id: r.id, leadId: r.lead_id, actorId: r.actor_id, kind: r.kind, summary: r.summary, occurredAt: r.occurred_at,
});
const toRow = (f: LeadFields) => ({
  full_name: f.fullName, email: f.email, phone: f.phone, occupation: f.occupation, is_business_owner: f.isBusinessOwner,
  referral_source: f.referralSource, primary_goals: f.primaryGoals, notes: f.notes, discovery_session_at: f.discoverySessionAt,
  estimated_value_cents: f.estimatedValueCents, next_follow_up_on: f.nextFollowUpOn,
});

async function supabaseCrmStore(actor: CrmActor): Promise<CrmStore> {
  const sb = await createSupabaseServerClient();
  const exists = async (id: string) =>
    !!ok(await sb.from("leads").select("id").eq("id", id).maybeSingle(), "lead lookup");
  return {
    async listLeads() {
      return (ok(await sb.from("leads").select(COLS).order("stage_position").limit(1000), "leads") as any[]).map(toLead);
    },
    async listActivities(leadIds) {
      let q = sb.from("lead_activities").select("id, lead_id, actor_id, kind, summary, occurred_at").order("occurred_at", { ascending: false }).limit(2000);
      if (leadIds) q = q.in("lead_id", leadIds);
      return (ok(await q, "lead activities") as any[]).map(toActivity);
    },
    async getLead(id) {
      const r = ok(await sb.from("leads").select(COLS).eq("id", id).maybeSingle(), "lead");
      return r ? toLead(r) : null;
    },
    async createLead(f) {
      const top = ok(await sb.from("leads").select("stage_position").eq("stage", f.stage).order("stage_position").limit(1), "lead position") as any[];
      const position = Math.min(0, top[0]?.stage_position ?? 0) - 1;
      const r = ok(await sb.from("leads").insert({ ...toRow(f), stage: f.stage, stage_position: position, owner_id: actor.id }).select("id").single(), "lead insert");
      return (r as any).id as string;
    },
    async updateLead(id, f) {
      if (!(await exists(id))) throw new LeadNotFoundError();
      ok(await sb.from("leads").update(toRow(f)).eq("id", id), "lead update");
    },
    async moveLead(id, stage, order) {
      if (!(await exists(id))) throw new LeadNotFoundError();
      ok(await sb.from("leads").update({ stage }).eq("id", id), "lead move");
      await Promise.all(order.map(async (lid, i) => ok(await sb.from("leads").update({ stage_position: i }).eq("id", lid).eq("stage", stage), "lead reorder")));
    },
    async addActivity(leadId, kind, summary) {
      ok(await sb.from("lead_activities").insert({ lead_id: leadId, actor_id: actor.id, kind, summary }), "lead activity");
    },
    async deleteLead(id) {
      if (!(await exists(id))) throw new LeadNotFoundError();
      ok(await sb.from("leads").delete().eq("id", id), "lead delete");
    },
  };
}
