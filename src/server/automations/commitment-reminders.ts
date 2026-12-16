import "server-only";
import { dataMode } from "@/lib/config/env";
import { getAutomationJobStore, type AutomationStore } from "@/lib/automations/store";
import { indexCompletions, itemsForDay } from "@/lib/domain/accountability";
import { minutesOfDay, toDateKey } from "@/lib/domain/dates";
import { formatHhmm, reminderDue } from "@/lib/domain/routine";
import { demoRepository } from "@/lib/repo/demo";
import { createSupabaseRepository } from "@/lib/repo/supabase";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendPush } from "../notify";

export interface CommitmentReminderResult { mode: string; due: number; sent: number; previewed: number; skipped: number; alreadySent: number }

/**
 * Push reminders at a commitment's reminder time (client's local time), only if it isn't done yet.
 * Runs every few minutes; each commitment is claimed once per day. Preview mode records but never sends.
 * The notification carries the commitment title only — nothing about how the client is doing.
 */
export async function runCommitmentReminders(now: Date, store: AutomationStore = getAutomationJobStore()): Promise<CommitmentReminderResult> {
  const mode = await store.getDeliveryMode();
  const result: CommitmentReminderResult = { mode, due: 0, sent: 0, previewed: 0, skipped: 0, alreadySent: 0 };
  if (mode === "off") return result;
  const rule = (await store.listRules()).find((r) => r.key === "event_commitment_reminder");
  if (!rule?.enabled) return result;

  const repo = dataMode() === "demo" ? demoRepository : await createSupabaseRepository(createSupabaseAdminClient());
  const clients = await repo.loadClients(await repo.listAllClientIds(), { includePrivateNotes: false, includePayments: false });
  for (const data of clients) {
    if (data.onboarding && !data.onboarding.completedAt) continue;
    const tz = data.profile.timezone;
    const today = toDateKey(now, tz);
    const nowMin = minutesOfDay(now, tz);
    const habits = data.clientProfile.faithCommitmentsEnabled ? data.habits : data.habits.filter((h) => h.pillar !== "faith");
    for (const item of itemsForDay(habits, indexCompletions(data.completions), data.restDays, today)) {
      const h = item.habit;
      if (!h.reminderTime || item.completion || item.isRestDay || !reminderDue(h.reminderTime, nowMin)) continue;
      result.due++;
      const logId = await store.claim({ ruleKey: "event_commitment_reminder", recipientId: data.profile.id, idempotencyKey: `commitment_reminder:${h.id}:${today}`, subject: `Reminder: ${h.title}`.slice(0, 120), channel: "push" });
      if (!logId) { result.alreadySent++; continue; }
      if (mode === "preview") { await store.finish(logId, "preview"); result.previewed++; continue; }
      const n = await sendPush(data.profile.id, { title: h.title, body: `Planned for ${formatHhmm(h.scheduledTime ?? h.reminderTime)}. Tap to check it off.`, url: "/client" }).catch(() => 0);
      await store.finish(logId, n > 0 ? "sent" : "skipped", n > 0 ? null : "no devices with notifications on");
      if (n > 0) result.sent++; else result.skipped++;
    }
  }
  return result;
}
