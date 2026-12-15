"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/viewer";
import { AccessDeniedError } from "@/lib/dal/access";
import { WEEK_ITEM_KINDS, type ProgramWeek, type WeekItemKind } from "@/lib/domain/types";
import { getRepository } from "@/lib/repo";
import { coachGuard, failure, refreshClient, UserFacingError, viewGuard, type ActionResult } from "./shared";
import { notifyPlanUpdated } from "./notify-events";

const kinds = Object.keys(WEEK_ITEM_KINDS) as [WeekItemKind, ...WeekItemKind[]];
const nullableText = (max: number) => z.string().trim().max(max).nullable().transform((v) => (v ? v : null));

const itemSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{0,64}$/),
  kind: z.enum(kinds),
  title: z.string().trim().min(2, "Give every item a title.").max(200),
  description: nullableText(2000),
  url: z.string().trim().max(500).nullable().transform((v) => (v ? v : null))
    .refine((v) => v === null || /^https:\/\/[^\s]+$/i.test(v), "Links must start with https://"),
});

const weekSchema = z.object({
  weekNumber: z.number().int().min(1).max(52),
  title: z.string().trim().min(2, "Give the week a title.").max(120),
  focusAreas: z.array(z.string().trim().min(1).max(80)).max(12, "Keep it to 12 focus areas or fewer."),
  content: z.array(itemSchema).max(20, "Keep it to 20 items per week."),
});
export type WeekInput = z.input<typeof weekSchema>;

/** New items get a server-generated id; existing ids are kept so client check-offs survive edits. */
function withIds(week: z.output<typeof weekSchema>): ProgramWeek {
  const seen = new Set<string>();
  return {
    ...week,
    content: week.content.map((i) => {
      const id = i.id && !seen.has(i.id) ? i.id : randomUUID();
      seen.add(id);
      return { ...i, id };
    }),
  };
}

// ── Master template (super administrator) ─────────────────────────────────────
export async function saveTemplateWeek(input: WeekInput): Promise<ActionResult> {
  try {
    const week = withIds(weekSchema.parse(input));
    const viewer = await requireStaff();
    if (!viewer.isAdmin) throw new AccessDeniedError();
    const repo = await getRepository();
    const template = await repo.getTemplate();
    if (week.weekNumber > template.durationWeeks) throw new UserFacingError("That week isn't part of the program.");
    await repo.saveTemplateWeek(template.id, week);
    await repo.writeAudit({ actorId: viewer.id, action: "program.template_week.update", entityType: "program_week", entityId: String(week.weekNumber), clientId: null });
    revalidatePath("/mentor/program");
    return { ok: true, message: `Week ${week.weekNumber} saved. Applies to new enrollments.` };
  } catch (e) {
    return failure(e, "program");
  }
}

// ── A client's own program ─────────────────────────────────────────────────────
async function clientProgram(clientId: string) {
  const ctx = await coachGuard(clientId);
  const [data] = await ctx.repo.loadClients([clientId], { includePrivateNotes: true, includePayments: false });
  if (!data?.enrollment) throw new UserFacingError("This client has no active enrollment.");
  return { ...ctx, data, enrollment: data.enrollment };
}

const clientWeekSchema = weekSchema.extend({ clientId: z.uuid(), mentorNotes: nullableText(4000) });

export async function saveClientWeek(input: z.input<typeof clientWeekSchema>): Promise<ActionResult> {
  try {
    const { clientId, mentorNotes, ...rest } = clientWeekSchema.parse(input);
    const { viewer, repo, enrollment } = await clientProgram(clientId);
    if (rest.weekNumber > enrollment.durationWeeks) throw new UserFacingError("That week isn't part of the program.");
    await repo.saveEnrollmentWeek({ enrollmentId: enrollment.id, clientId, week: { ...withIds(rest), mentorNotes } });
    await repo.writeAudit({ actorId: viewer.id, action: "program.client_week.update", entityType: "enrollment_week", entityId: String(rest.weekNumber), clientId });
    refreshClient(clientId);
    notifyPlanUpdated(clientId, viewer.profile.fullName, "program");
    return { ok: true, message: `Week ${rest.weekNumber} saved` };
  } catch (e) {
    return failure(e, "program");
  }
}

const resetSchema = z.object({ clientId: z.uuid(), weekNumber: z.number().int().min(1).max(52) });

/** Restores the template's title, focus areas and items for one week. Private notes are kept. */
export async function resetClientWeek(input: z.input<typeof resetSchema>): Promise<ActionResult> {
  try {
    const { clientId, weekNumber } = resetSchema.parse(input);
    const { viewer, repo, enrollment, data } = await clientProgram(clientId);
    const t = (await repo.getTemplate()).weeks.find((w) => w.weekNumber === weekNumber);
    if (!t) throw new UserFacingError("That week isn't in the template.");
    const current = data.programWeeks.find((w) => w.weekNumber === weekNumber);
    await repo.saveEnrollmentWeek({ enrollmentId: enrollment.id, clientId, week: { ...t, mentorNotes: current?.mentorNotes ?? null } });
    await repo.writeAudit({ actorId: viewer.id, action: "program.client_week.reset", entityType: "enrollment_week", entityId: String(weekNumber), clientId });
    refreshClient(clientId);
    return { ok: true, message: `Week ${weekNumber} reset to the template` };
  } catch (e) {
    return failure(e, "program");
  }
}

const toggleSchema = z.object({ clientId: z.uuid(), itemId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/), done: z.boolean() });

/** Client (or their coach) checks off an assignment or action item. */
export async function toggleWeekItem(input: z.input<typeof toggleSchema>): Promise<ActionResult> {
  try {
    const { clientId, itemId, done } = toggleSchema.parse(input);
    const { viewer, repo } = await viewGuard(clientId);
    const [data] = await repo.loadClients([clientId], { includePrivateNotes: false, includePayments: false });
    if (!data?.enrollment) throw new UserFacingError("No active program.");
    const week = data.programWeeks.find((w) => w.content?.some((i) => i.id === itemId));
    const item = week?.content?.find((i) => i.id === itemId);
    if (!week || !item) throw new UserFacingError("That item is no longer in your program.");
    if (item.kind !== "assignment" && item.kind !== "action_item") throw new UserFacingError("Only assignments and action items can be checked off.");
    await repo.setWeekItemCompleted({ clientId, enrollmentId: data.enrollment.id, weekNumber: week.weekNumber, itemId, done });
    await repo.writeAudit({ actorId: viewer.id, action: done ? "program.item.complete" : "program.item.reopen", entityType: "week_item", entityId: itemId, clientId });
    refreshClient(clientId);
    revalidatePath("/client/program");
    return { ok: true };
  } catch (e) {
    return failure(e, "program");
  }
}
