"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/viewer";
import { getCrmStore, LeadNotFoundError, type LeadFields } from "@/lib/crm/store";
import { AccessDeniedError } from "@/lib/dal/access";
import { ACTIVITY_KINDS, LEAD_STAGE_KEYS, reorderColumn, stageChangeSummary, stageLabel } from "@/lib/domain/crm";
import { getRepository } from "@/lib/repo";
import { failure, UserFacingError, type ActionResult } from "./shared";

/** Sales pipeline actions: zod-validate → staff check → mutate (RLS-scoped) → audit (ids only) → revalidate. */

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
const optText = (max: number) => z.preprocess(blank, z.string().trim().max(max, `Keep it under ${max} characters.`).nullable().default(null));

const leadFields = z.object({
  fullName: z.string().trim().min(1, "Enter a name.").max(120),
  email: z.preprocess(blank, z.email("Enter a valid email.").max(320).nullable().default(null)),
  phone: z.preprocess(blank, z.string().trim().max(32).regex(/^[0-9+().\- ]+$/, "Enter a valid phone number.").nullable().default(null)),
  occupation: optText(120),
  isBusinessOwner: z.preprocess((v) => (v === "yes" ? true : v === "no" ? false : v === "" || v == null ? null : v), z.boolean().nullable().default(null)),
  referralSource: optText(120),
  primaryGoals: optText(2000),
  notes: optText(8000),
  discoverySessionAt: z.preprocess(blank, z.iso.datetime({ offset: true }).nullable().default(null)),
  estimatedValue: z.preprocess(blank, z.coerce.number().min(0, "Value can't be negative.").max(1_000_000).nullable().default(null)),
  nextFollowUpOn: z.preprocess(blank, z.iso.date("Pick a valid date.").nullable().default(null)),
});

const toFields = (p: z.infer<typeof leadFields>): LeadFields => ({
  fullName: p.fullName, email: p.email?.toLowerCase() ?? null, phone: p.phone, occupation: p.occupation,
  isBusinessOwner: p.isBusinessOwner, referralSource: p.referralSource, primaryGoals: p.primaryGoals, notes: p.notes,
  discoverySessionAt: p.discoverySessionAt,
  estimatedValueCents: p.estimatedValue === null ? null : Math.round(p.estimatedValue * 100),
  nextFollowUpOn: p.nextFollowUpOn,
});

const uuidish = z.string().min(1).max(64);
const stage = z.enum(LEAD_STAGE_KEYS);

async function context() {
  const viewer = await requireStaff();
  const store = await getCrmStore({ id: viewer.id, isAdmin: viewer.isAdmin });
  const audit = async (action: string, leadId: string) =>
    (await getRepository()).writeAudit({ actorId: viewer.id, action, entityType: "lead", entityId: leadId, clientId: null });
  return { viewer, store, audit };
}

function refresh(leadId?: string) {
  revalidatePath("/mentor/pipeline");
  if (leadId) revalidatePath(`/mentor/pipeline/${leadId}`);
  revalidatePath("/mentor");
}

const fail = (e: unknown, scope: string): { ok: false; error: string } =>
  failure(e instanceof LeadNotFoundError ? new AccessDeniedError() : e, scope) as { ok: false; error: string };

export async function createLead(input: Record<string, unknown>): Promise<ActionResult & { leadId?: string }> {
  try {
    const { store, audit } = await context();
    const fields = toFields(leadFields.parse(input));
    const s = stage.parse(input.stage ?? "new_lead");
    const id = await store.createLead({ ...fields, stage: s });
    await audit("lead.created", id);
    refresh();
    return { ok: true, message: `${fields.fullName} added to the pipeline.`, leadId: id };
  } catch (e) {
    return fail(e, "lead create");
  }
}

export async function updateLead(input: Record<string, unknown>): Promise<ActionResult> {
  try {
    const { store, audit } = await context();
    const id = uuidish.parse(input.leadId);
    await store.updateLead(id, toFields(leadFields.parse(input)));
    await audit("lead.updated", id);
    refresh(id);
    return { ok: true, message: "Lead saved." };
  } catch (e) {
    return fail(e, "lead update");
  }
}

/** Drag-and-drop or "Move to". `beforeId` = the card it was dropped above; null = bottom of the column. */
export async function moveLead(input: { leadId: string; stage: string; beforeId: string | null }): Promise<ActionResult> {
  try {
    const { store, audit } = await context();
    const id = uuidish.parse(input.leadId);
    const to = stage.parse(input.stage);
    const beforeId = input.beforeId === null ? null : uuidish.parse(input.beforeId);
    const lead = await store.getLead(id);
    if (!lead) throw new AccessDeniedError();
    const column = (await store.listLeads())
      .filter((l) => l.stage === to)
      .sort((a, b) => a.stagePosition - b.stagePosition || b.createdAt.localeCompare(a.createdAt))
      .map((l) => l.id);
    await store.moveLead(id, to, reorderColumn(column, id, beforeId));
    if (lead.stage !== to) {
      await store.addActivity(id, "stage_change", stageChangeSummary(lead.stage, to));
      await audit("lead.stage_changed", id);
    }
    refresh(id);
    return { ok: true, message: lead.stage !== to ? `${lead.fullName} → ${stageLabel(to)}` : undefined };
  } catch (e) {
    return fail(e, "lead move");
  }
}

const activityInput = z.object({
  leadId: uuidish,
  kind: z.enum(ACTIVITY_KINDS),
  summary: z.string().trim().min(1, "Write a short summary.").max(4000, "Keep it under 4,000 characters."),
  nextFollowUpOn: z.preprocess(blank, z.iso.date("Pick a valid date.").nullable().optional()),
});

/** Logs a call, email, text, meeting or note; optionally sets the next follow-up date in the same step. */
export async function logLeadActivity(input: Record<string, unknown>): Promise<ActionResult> {
  try {
    const { store, audit } = await context();
    const p = activityInput.parse(input);
    const lead = await store.getLead(p.leadId);
    if (!lead) throw new AccessDeniedError();
    await store.addActivity(p.leadId, p.kind, p.summary);
    if (p.nextFollowUpOn !== undefined && p.nextFollowUpOn !== lead.nextFollowUpOn) {
      await store.updateLead(lead.id, { ...lead, nextFollowUpOn: p.nextFollowUpOn });
    }
    await audit("lead.activity_logged", p.leadId);
    refresh(p.leadId);
    return { ok: true, message: "Logged." };
  } catch (e) {
    return fail(e, "lead activity");
  }
}

/** Permanently deletes a lead and its history. Administrator only (e.g. spam, or a privacy request). */
export async function deleteLead(input: { leadId: string; confirm: boolean }): Promise<ActionResult> {
  try {
    const { viewer, store, audit } = await context();
    if (!viewer.isAdmin) throw new AccessDeniedError();
    if (input.confirm !== true) throw new UserFacingError("Confirm the deletion first.");
    const id = uuidish.parse(input.leadId);
    await store.deleteLead(id);
    await audit("lead.deleted", id);
    refresh();
    return { ok: true, message: "Lead deleted." };
  } catch (e) {
    return fail(e, "lead delete");
  }
}
