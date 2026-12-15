"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireClient, requireStaff } from "@/lib/auth/viewer";
import { getAutomationStore } from "@/lib/automations/store";
import { getNow } from "@/lib/config/env";
import { REMINDER_KEYS } from "@/lib/domain/reminders";
import { getRepository } from "@/lib/repo";
import { runAutomations } from "./automations/run";
import { failure, UserFacingError, type ActionResult } from "./shared";

/** Automations are administrator-only. RLS on automation_rules/logs/application_settings enforces it too. */
async function adminContext() {
  const viewer = await requireStaff();
  if (!viewer.isAdmin) throw new UserFacingError("Only the administrator can change automations.");
  return { viewer, store: await getAutomationStore(), repo: await getRepository() };
}

const refresh = () => revalidatePath("/mentor/automations");

export async function setDeliveryMode(mode: "off" | "preview" | "live"): Promise<ActionResult> {
  try {
    const m = z.enum(["off", "preview", "live"]).parse(mode);
    const { viewer, store, repo } = await adminContext();
    await store.setDeliveryMode(m);
    await repo.writeAudit({ actorId: viewer.id, action: `automations.mode_${m}`, entityType: "application_settings", entityId: null, clientId: null });
    refresh();
    return { ok: true, message: m === "live" ? "Live: reminders now go to clients." : m === "preview" ? "Preview: reminders come to you only." : "Reminders paused." };
  } catch (e) {
    return failure(e, "automations.mode");
  }
}

const ruleSchema = z.object({
  key: z.enum(REMINDER_KEYS as [string, ...string[]]),
  enabled: z.boolean().optional(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a time").optional(),
});

export async function updateReminderRule(input: { key: string; enabled?: boolean; time?: string }): Promise<ActionResult> {
  try {
    const v = ruleSchema.parse(input);
    if (v.time && (v.time < "07:00" || v.time > "20:59")) throw new UserFacingError("Reminders go out between 7:00 AM and 9:00 PM.");
    const { viewer, store, repo } = await adminContext();
    await store.updateRule(v.key as (typeof REMINDER_KEYS)[number], { enabled: v.enabled, time: v.time });
    await repo.writeAudit({ actorId: viewer.id, action: "automations.rule_updated", entityType: "automation_rules", entityId: null, clientId: null });
    refresh();
    return { ok: true, message: v.enabled === undefined ? "Time saved." : v.enabled ? "Reminder on." : "Reminder off." };
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Check the form." };
    return failure(e, "automations.rule");
  }
}

/** Runs the job now, exactly like the hourly schedule (same idempotency, same delivery mode). */
export async function runAutomationsNow(): Promise<ActionResult> {
  try {
    const { viewer, repo } = await adminContext();
    const r = await runAutomations(getNow());
    await repo.writeAudit({ actorId: viewer.id, action: "automations.run_now", entityType: "automation_logs", entityId: null, clientId: null });
    refresh();
    if (r.mode === "off") return { ok: true, message: "Reminders are paused. Nothing sent." };
    if (!r.due) return { ok: true, message: "Nothing is due right now." };
    const parts = [r.sent && `${r.sent} sent`, r.previewed && `${r.previewed} previewed to you`, r.alreadySent && `${r.alreadySent} already sent earlier`, r.skipped && `${r.skipped} skipped`, r.failed && `${r.failed} failed`].filter(Boolean);
    return { ok: true, message: parts.join(", ") + "." };
  } catch (e) {
    return failure(e, "automations.run");
  }
}

/** Client opt-out for reminder emails. Account and payment emails are not affected. */
export async function setReminderEmails(on: boolean): Promise<ActionResult> {
  try {
    const viewer = await requireClient();
    const repo = await getRepository();
    await repo.updateClientPreferences(viewer.id, { reminderEmails: z.boolean().parse(on) });
    await repo.writeAudit({ actorId: viewer.id, action: on ? "reminders.opt_in" : "reminders.opt_out", entityType: "client_profiles", entityId: viewer.id, clientId: viewer.id });
    revalidatePath("/client/settings");
    return { ok: true, message: on ? "Reminder emails on." : "Reminder emails off." };
  } catch (e) {
    return failure(e, "reminders.preference");
  }
}
