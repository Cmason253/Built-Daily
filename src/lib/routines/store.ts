import "server-only";
import { randomUUID } from "node:crypto";
import { dataMode } from "../config/env";
import type { RoutineDraft, RoutineItem, RoutineSource, RoutineTemplate, TemplateItem, TemplateKind } from "../domain/routine-builder";
import { STARTER_TEMPLATES } from "../domain/routine-starters";
import { createSupabaseServerClient } from "../supabase/server";

/**
 * Routine templates and per-client drafts (migration 29).
 * Supabase runs as the signed-in user, so RLS is the final word: staff read templates; starters are
 * admin-edited; a mentor edits their own templates; drafts are visible only to the client's coaches.
 * The demo store relies on the DAL/actions, which check access first.
 */
export interface RoutineStore {
  listTemplates(): Promise<RoutineTemplate[]>;
  getTemplate(id: string): Promise<RoutineTemplate | null>;
  saveTemplate(byUserId: string, t: { id?: string; name: string; description: string | null; kind: TemplateKind; items: TemplateItem[] }): Promise<string>;
  deleteTemplate(id: string): Promise<void>;
  getDraft(clientId: string): Promise<RoutineDraft | null>;
  saveDraft(byUserId: string, d: Omit<RoutineDraft, "updatedAt">): Promise<void>;
  deleteDraft(clientId: string): Promise<void>;
  /** Client ids (among those given) with an unpublished draft. */
  draftClientIds(clientIds: string[]): Promise<Set<string>>;
}

export class RoutineUserError extends Error {}

export async function getRoutineStore(): Promise<RoutineStore> {
  return dataMode() === "supabase" ? supabaseRoutineStore() : demoRoutineStore();
}

/* ---------------------------------- demo ---------------------------------- */

interface DemoRoutines { templates: RoutineTemplate[]; drafts: Map<string, RoutineDraft> }
const g = globalThis as unknown as { __bdRoutines?: DemoRoutines };
function demo(): DemoRoutines {
  g.__bdRoutines ??= { templates: structuredClone(STARTER_TEMPLATES), drafts: new Map() };
  return g.__bdRoutines;
}
const byName = (a: RoutineTemplate, b: RoutineTemplate) => Number(b.isStarter) - Number(a.isStarter) || a.name.localeCompare(b.name);

function demoRoutineStore(): RoutineStore {
  const d = demo();
  return {
    async listTemplates() { return structuredClone([...d.templates].sort(byName)); },
    async getTemplate(id) { const t = d.templates.find((x) => x.id === id); return t ? structuredClone(t) : null; },
    async saveTemplate(by, t) {
      if (t.id) {
        const cur = d.templates.find((x) => x.id === t.id);
        if (!cur) throw new RoutineUserError("That template no longer exists.");
        Object.assign(cur, { name: t.name, description: t.description, kind: t.kind, items: structuredClone(t.items) });
        return cur.id;
      }
      const id = randomUUID();
      d.templates.push({ id, name: t.name, description: t.description, kind: t.kind, isStarter: false, createdBy: by, items: structuredClone(t.items) });
      return id;
    },
    async deleteTemplate(id) { d.templates = d.templates.filter((t) => t.id !== id); },
    async getDraft(clientId) { const x = d.drafts.get(clientId); return x ? structuredClone(x) : null; },
    async saveDraft(_by, draft) { d.drafts.set(draft.clientId, { ...structuredClone(draft), updatedAt: new Date().toISOString() }); },
    async deleteDraft(clientId) { d.drafts.delete(clientId); },
    async draftClientIds(ids) { return new Set(ids.filter((id) => d.drafts.has(id))); },
  };
}

/* -------------------------------- supabase -------------------------------- */

type TplRow = { id: string; name: string; description: string | null; kind: TemplateKind; is_starter: boolean; created_by: string | null; items: unknown };
type DraftRow = { client_id: string; items: unknown; effective_from: string; source: RoutineSource; template_name: string | null; ai_instructions: string | null; updated_at: string };
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const toTemplate = (r: TplRow): RoutineTemplate => ({ id: r.id, name: r.name, description: r.description, kind: r.kind, isStarter: r.is_starter, createdBy: r.created_by, items: arr<TemplateItem>(r.items) });
const TPL_COLS = "id, name, description, kind, is_starter, created_by, items";

async function supabaseRoutineStore(): Promise<RoutineStore> {
  const sb = await createSupabaseServerClient();
  const check = <T>(r: { data: T; error: { message: string } | null }, what: string): T => {
    if (r.error) throw new Error(`routine store: ${what} failed`); // never include row data
    return r.data;
  };
  return {
    async listTemplates() {
      const rows = (check(await sb.from("routine_templates").select(TPL_COLS), "list templates") ?? []) as TplRow[];
      return rows.map(toTemplate).sort(byName);
    },
    async getTemplate(id) {
      const r = check(await sb.from("routine_templates").select(TPL_COLS).eq("id", id).maybeSingle(), "get template") as TplRow | null;
      return r ? toTemplate(r) : null;
    },
    async saveTemplate(by, t) {
      const row = { name: t.name, description: t.description, kind: t.kind, items: t.items };
      if (t.id) {
        const r = check(await sb.from("routine_templates").update(row).eq("id", t.id).select("id"), "update template");
        if (!r?.length) throw new RoutineUserError("You can only edit your own templates. Duplicate it to make changes.");
        return t.id;
      }
      const r = check(await sb.from("routine_templates").insert({ ...row, created_by: by, is_starter: false }).select("id").single(), "add template") as { id: string };
      return r.id;
    },
    async deleteTemplate(id) {
      const r = check(await sb.from("routine_templates").delete().eq("id", id).select("id"), "delete template");
      if (!r?.length) throw new RoutineUserError("You can only delete your own templates.");
    },
    async getDraft(clientId) {
      const r = check(await sb.from("routine_drafts").select("client_id, items, effective_from, source, template_name, ai_instructions, updated_at").eq("client_id", clientId).maybeSingle(), "get draft") as DraftRow | null;
      return r ? { clientId: r.client_id, items: arr<RoutineItem>(r.items), effectiveFrom: r.effective_from, source: r.source, templateName: r.template_name, aiInstructions: r.ai_instructions, updatedAt: r.updated_at } : null;
    },
    async saveDraft(by, x) {
      check(await sb.from("routine_drafts").upsert({
        client_id: x.clientId, items: x.items, effective_from: x.effectiveFrom, source: x.source,
        template_name: x.templateName, ai_instructions: x.aiInstructions, updated_by: by,
      }, { onConflict: "client_id" }), "save draft");
    },
    async deleteDraft(clientId) { check(await sb.from("routine_drafts").delete().eq("client_id", clientId), "delete draft"); },
    async draftClientIds(ids) {
      if (!ids.length) return new Set();
      const rows = (check(await sb.from("routine_drafts").select("client_id").in("client_id", ids), "list drafts") ?? []) as { client_id: string }[];
      return new Set(rows.map((r) => r.client_id));
    },
  };
}
