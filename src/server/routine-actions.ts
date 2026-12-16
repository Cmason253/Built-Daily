"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/viewer";
import { addDays, type DateKey } from "@/lib/domain/dates";
import {
  applyTemplate, draftItemsFromHabits, MAX_ROUTINE_ITEMS, planPublish, templateItemsFromDraft, validateDraft,
  type RoutineItem, type TemplateItem,
} from "@/lib/domain/routine-builder";
import { getRoutineStore, RoutineUserError } from "@/lib/routines/store";
import { coachGuard, failure, refreshClient, UserFacingError, type ActionResult } from "./shared";
import { notifyPlanUpdated } from "./notify-events";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 05:30.");
const text = (max: number) => z.string().trim().max(max);

const itemSchema = z.object({
  key: z.string().min(1).max(64),
  sourceHabitId: z.uuid().nullable(),
  title: text(120),
  description: text(500).nullable().transform((v) => v || null),
  pillar: z.enum(["mind", "body", "purpose", "faith"]),
  scheduledTime: hhmm.nullable(),
  dayBlock: z.enum(["morning", "work", "family", "evening"]).nullable(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7),
  oneTimeDate: z.iso.date().nullable(),
  reminder: z.boolean(),
  clientCanAdjust: z.boolean(),
  completionType: z.enum(["checkbox", "number", "duration", "text", "photo"]),
  targetValue: z.number().positive().max(100000).nullable(),
  targetUnit: text(20).nullable(),
  isWorkout: z.boolean(),
});
const itemsSchema = z.array(itemSchema).max(MAX_ROUTINE_ITEMS, `A routine can have at most ${MAX_ROUTINE_ITEMS} commitments.`);

const draftSchema = z.object({
  clientId: z.uuid(),
  items: itemsSchema,
  effectiveFrom: z.iso.date(),
  source: z.enum(["manual", "template", "ai"]).optional(),
  templateName: text(80).nullable().optional(),
});

const routinePath = (clientId: string) => `/mentor/clients/${clientId}/routine`;

/** Autosave of the mentor's working copy. Clients never see drafts. */
export async function saveRoutineDraft(input: z.input<typeof draftSchema>): Promise<ActionResult> {
  try {
    const v = draftSchema.parse(input);
    const { viewer } = await coachGuard(v.clientId);
    const store = await getRoutineStore();
    const cur = await store.getDraft(v.clientId);
    await store.saveDraft(viewer.id, {
      clientId: v.clientId, items: v.items, effectiveFrom: v.effectiveFrom,
      source: v.source ?? cur?.source ?? "manual", templateName: v.templateName ?? cur?.templateName ?? null, aiInstructions: cur?.aiInstructions ?? null,
    });
    revalidatePath("/mentor/routines");
    return { ok: true, message: "Draft saved" };
  } catch (e) {
    return failure(e, "routine draft");
  }
}

export async function discardRoutineDraft(input: { clientId: string }): Promise<ActionResult> {
  try {
    const { clientId } = z.object({ clientId: z.uuid() }).parse(input);
    await coachGuard(clientId);
    await (await getRoutineStore()).deleteDraft(clientId);
    revalidatePath(routinePath(clientId));
    revalidatePath("/mentor/routines");
    return { ok: true, message: "Draft discarded" };
  } catch (e) {
    return failure(e, "routine draft");
  }
}

/** Publishes the draft from its start date. History is preserved (see planPublish). */
export async function publishRoutine(input: z.input<typeof draftSchema>): Promise<ActionResult> {
  try {
    const v = draftSchema.parse(input);
    const { viewer, repo, today } = await coachGuard(v.clientId);
    const [data] = await repo.loadClients([v.clientId], { includePrivateNotes: false, includePayments: false });
    if (!data) throw new UserFacingError("Client not found.");
    const items = v.items as RoutineItem[];
    const problems = validateDraft(items, v.effectiveFrom, today, { faithAllowed: data.clientProfile.faithCommitmentsEnabled });
    if (problems.length) throw new UserFacingError(problems[0]);

    const hasHistory = new Set(data.completions.map((c) => c.habitId));
    const plan = planPublish(data.habits, items, v.effectiveFrom, today, hasHistory);
    const byId = new Map(data.habits.map((h) => [h.id, h]));

    for (const e of plan.ends) {
      const h = byId.get(e.habitId)!;
      const base = { title: h.title, description: h.description, pillar: h.pillar, completionType: h.completionType, targetValue: h.targetValue, targetUnit: h.targetUnit, isWorkout: h.isWorkout };
      await repo.updateHabit(h.id, e.endDate === null ? { ...base, endDate: null, isActive: false } : { ...base, endDate: e.endDate });
    }
    for (const u of plan.updates) await repo.updateHabit(u.habitId, u.fields, u.schedules);
    for (const c of plan.creates) await repo.createHabit({ ...c, clientId: v.clientId, createdBy: viewer.id, endDate: null });

    await (await getRoutineStore()).deleteDraft(v.clientId);
    await repo.writeAudit({ actorId: viewer.id, action: "routine.publish", entityType: "client", entityId: v.clientId, clientId: v.clientId });
    refreshClient(v.clientId);
    revalidatePath("/mentor/routines");
    const changes = plan.creates.length + plan.updates.length + plan.ends.length;
    if (changes) notifyPlanUpdated(v.clientId, viewer.profile.fullName, "daily routine");
    const when = v.effectiveFrom === today ? "today" : `on ${v.effectiveFrom}`;
    return { ok: true, message: changes ? `Routine published · takes effect ${when}` : "No changes to publish" };
  } catch (e) {
    return failure(e, "routine publish");
  }
}

/* -------------------------------- templates -------------------------------- */

const templateItemSchema = itemSchema.omit({ key: true, sourceHabitId: true, oneTimeDate: true });
const templateSchema = z.object({
  id: z.uuid().nullable(),
  name: text(80).min(2, "Give the template a name."),
  description: text(300).nullable().transform((v) => v || null),
  kind: z.enum(["weekday", "weekend", "business_owner", "working_parent", "fitness", "custom"]),
  items: z.array(templateItemSchema).min(1, "Add at least one commitment.").max(MAX_ROUTINE_ITEMS),
});

async function assertCanEditTemplate(id: string) {
  const viewer = await requireStaff();
  const t = await (await getRoutineStore()).getTemplate(id);
  if (!t) throw new UserFacingError("That template no longer exists.");
  if (!viewer.isAdmin && (t.isStarter || t.createdBy !== viewer.id)) throw new UserFacingError("You can only change your own templates. Duplicate it to make changes.");
  return viewer;
}

export async function saveRoutineTemplate(input: z.input<typeof templateSchema>): Promise<ActionResult & { id?: string }> {
  try {
    const v = templateSchema.parse(input);
    const viewer = v.id ? await assertCanEditTemplate(v.id) : await requireStaff();
    const items = v.items.map((i) => ({ ...i, daysOfWeek: [...new Set(i.daysOfWeek)].sort() })) as TemplateItem[];
    if (items.some((i) => !i.daysOfWeek.length)) throw new UserFacingError("Every commitment needs at least one day.");
    const id = await (await getRoutineStore()).saveTemplate(viewer.id, { id: v.id ?? undefined, name: v.name, description: v.description, kind: v.kind, items });
    revalidatePath("/mentor/routines");
    return { ok: true, message: "Template saved", id };
  } catch (e) {
    if (e instanceof RoutineUserError) return { ok: false, error: e.message };
    return failure(e, "routine template");
  }
}

/** Saves a client's draft as a new template (dated one-time items are left out). */
export async function saveDraftAsTemplate(input: { clientId: string; items: unknown; name: string; description?: string | null }): Promise<ActionResult> {
  try {
    const v = z.object({ clientId: z.uuid(), items: itemsSchema, name: text(80).min(2, "Give the template a name."), description: text(300).nullable().optional() }).parse(input);
    const { viewer } = await coachGuard(v.clientId);
    const items = templateItemsFromDraft(v.items as RoutineItem[]).map((i) => ({ ...i, pillar: i.pillar, clientCanAdjust: i.clientCanAdjust }));
    if (!items.length) throw new UserFacingError("Add recurring commitments before saving a template.");
    await (await getRoutineStore()).saveTemplate(viewer.id, { name: v.name, description: v.description || null, kind: "custom", items });
    revalidatePath("/mentor/routines");
    return { ok: true, message: "Saved to your template library" };
  } catch (e) {
    return failure(e, "routine template");
  }
}

export async function duplicateRoutineTemplate(input: { id: string }): Promise<ActionResult> {
  try {
    const { id } = z.object({ id: z.uuid() }).parse(input);
    const viewer = await requireStaff();
    const store = await getRoutineStore();
    const t = await store.getTemplate(id);
    if (!t) throw new UserFacingError("That template no longer exists.");
    await store.saveTemplate(viewer.id, { name: `${t.name} (copy)`.slice(0, 80), description: t.description, kind: t.kind, items: t.items });
    revalidatePath("/mentor/routines");
    return { ok: true, message: "Template duplicated" };
  } catch (e) {
    return failure(e, "routine template");
  }
}

export async function deleteRoutineTemplate(input: { id: string }): Promise<ActionResult> {
  try {
    const { id } = z.object({ id: z.uuid() }).parse(input);
    await assertCanEditTemplate(id);
    await (await getRoutineStore()).deleteTemplate(id);
    revalidatePath("/mentor/routines");
    return { ok: true, message: "Template deleted" };
  } catch (e) {
    if (e instanceof RoutineUserError) return { ok: false, error: e.message };
    return failure(e, "routine template");
  }
}

/**
 * Applies a template to one or more clients as a *draft* each. Nothing reaches a client until the
 * mentor reviews and publishes that client's routine. Each client gets an independent copy.
 */
export async function applyTemplateToClients(input: { templateId: string; clientIds: string[]; mode: "replace" | "add" }): Promise<ActionResult> {
  try {
    const v = z.object({ templateId: z.uuid(), clientIds: z.array(z.uuid()).min(1, "Pick at least one client.").max(50), mode: z.enum(["replace", "add"]) }).parse(input);
    const store = await getRoutineStore();
    const t = await store.getTemplate(v.templateId);
    if (!t) throw new UserFacingError("That template no longer exists.");
    for (const clientId of [...new Set(v.clientIds)]) {
      const { viewer, repo, today } = await coachGuard(clientId);
      const draft = await store.getDraft(clientId);
      let base = draft?.items;
      if (!base) {
        const [data] = await repo.loadClients([clientId], { includePrivateNotes: false, includePayments: false });
        base = draftItemsFromHabits(data?.habits ?? [], today, randomUUID);
      }
      const items = applyTemplate(base, t, v.mode, randomUUID);
      if (items.length > MAX_ROUTINE_ITEMS) throw new UserFacingError(`That would give a client more than ${MAX_ROUTINE_ITEMS} commitments. Use "Replace" instead.`);
      const effectiveFrom: DateKey = draft?.effectiveFrom && draft.effectiveFrom >= today ? draft.effectiveFrom : addDays(today, 1);
      await store.saveDraft(viewer.id, { clientId, items, effectiveFrom, source: "template", templateName: t.name, aiInstructions: null });
      await repo.writeAudit({ actorId: viewer.id, action: "routine.template_applied", entityType: "client", entityId: clientId, clientId });
      revalidatePath(routinePath(clientId));
    }
    revalidatePath("/mentor/routines");
    const n = new Set(v.clientIds).size;
    return { ok: true, message: `Draft ready for ${n} client${n === 1 ? "" : "s"} · review and publish each` };
  } catch (e) {
    return failure(e, "routine template");
  }
}
