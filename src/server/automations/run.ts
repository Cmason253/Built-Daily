import "server-only";
import { dataMode, env } from "@/lib/config/env";
import { getAutomationJobStore, type AutomationStore } from "@/lib/automations/store";
import { REMINDER_KEYS, dueClientReminders, dueMentorBriefing, type DeliveryMode, type DueMessage } from "@/lib/domain/reminders";
import { summarizeClient } from "@/lib/domain/summary";
import { sendEmail } from "@/lib/email/send";
import { demoRepository } from "@/lib/repo/demo";
import { createSupabaseRepository } from "@/lib/repo/supabase";
import type { Repository } from "@/lib/repo/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export interface RunResult {
  mode: DeliveryMode;
  due: number;
  sent: number;
  previewed: number;
  skipped: number;
  failed: number;
  alreadySent: number;
}

const SITE = () => (env.NEXT_PUBLIC_SITE_URL ?? "https://www.built-daily.app").replace(/\/$/, "");

async function jobRepository(): Promise<Repository> {
  return dataMode() === "demo" ? demoRepository : createSupabaseRepository(createSupabaseAdminClient());
}

/** Works out what's due now and delivers it. Safe to run any number of times: every message is claimed once. */
export async function runAutomations(now: Date, store: AutomationStore = getAutomationJobStore()): Promise<RunResult> {
  const mode = await store.getDeliveryMode();
  const result: RunResult = { mode, due: 0, sent: 0, previewed: 0, skipped: 0, failed: 0, alreadySent: 0 };
  if (mode === "off") return result;
  const rules = await store.listRules();
  if (!rules.some((r) => r.enabled && (REMINDER_KEYS as string[]).includes(r.key))) return result;

  const repo = await jobRepository();
  const ids = await repo.listAllClientIds();
  const clients = await repo.loadClients(ids, { includePrivateNotes: false, includePayments: false });
  const inputs = clients.map((data) => ({ data, summary: summarizeClient(data, now) }));
  const due: DueMessage[] = dueClientReminders(rules, inputs, now, SITE());

  const briefing = rules.find((r) => r.key === "mentor_morning_briefing");
  if (briefing?.enabled) {
    const mentorIds = [...new Set(clients.map((c) => c.mentorId).filter((x): x is string => !!x))];
    for (const mentorId of mentorIds) {
      const [profile, settings] = await Promise.all([repo.getProfile(mentorId), repo.getMentorSettings(mentorId)]);
      if (!profile) continue;
      const mine = inputs.filter((i) => i.data.mentorId === mentorId && !(i.data.onboarding && !i.data.onboarding.completedAt)).map((i) => i.summary);
      const m = dueMentorBriefing(briefing, { id: mentorId, name: profile.fullName, settings, clients: mine }, now, SITE());
      if (m) due.push(m);
    }
  }
  result.due = due.length;
  if (!due.length) return result;

  const emails = new Map(clients.map((c) => [c.profile.id, c.profile.email]));
  const apiKey = await store.secret("resend_api_key");
  const admins = mode === "preview" ? await store.adminEmails() : [];

  for (const msg of due) {
    const logId = await store.claim({ ruleKey: msg.ruleKey, recipientId: msg.recipientId, idempotencyKey: msg.idempotencyKey, subject: msg.subject, channel: "email" });
    if (!logId) {
      result.alreadySent++;
      continue;
    }
    const recipient = emails.get(msg.recipientId) ?? (await repo.getProfile(msg.recipientId))?.email ?? null;
    const isMentorMail = msg.ruleKey === "mentor_morning_briefing";
    // Preview: client mail is redirected to the administrator. The mentor's own briefing goes to them either way.
    const to = mode === "live" || isMentorMail ? recipient : (admins[0] ?? null);
    if (!to) {
      await store.finish(logId, "skipped", "no recipient address");
      result.skipped++;
      continue;
    }
    if (!apiKey) {
      await store.finish(logId, "skipped", "email not configured");
      result.skipped++;
      continue;
    }
    const preview = mode === "preview" && !isMentorMail;
    const error = await sendEmail(
      apiKey,
      {
        to,
        subject: preview ? `[Preview for ${msg.recipientName}] ${msg.subject}` : msg.subject,
        lines: msg.lines,
        link: msg.link,
        linkLabel: msg.linkLabel,
        banner: preview ? `Preview: in live mode this goes to ${msg.recipientName}. Switch modes under Automations.` : undefined,
        footer: isMentorMail
          ? "You get this because the morning briefing is on. Turn it off under Automations."
          : `Don't want reminder emails? Turn them off any time: ${SITE()}/client/settings`,
      },
      msg.idempotencyKey,
    );
    if (error) {
      await store.finish(logId, "failed", error);
      result.failed++;
    } else if (preview) {
      await store.finish(logId, "preview");
      result.previewed++;
    } else {
      await store.finish(logId, "sent");
      result.sent++;
    }
  }
  return result;
}
