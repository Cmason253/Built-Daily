import "server-only";
import { notFound } from "next/navigation";
import type { Viewer } from "../auth/viewer";
import { getAutomationJobStore, getAutomationStore, type AutomationLog } from "../automations/store";
import { EVENT_INFO, EVENT_KEYS, REMINDERS, ruleTime, type DeliveryMode, type EventKey, type ReminderInfo, type ReminderKey, type RuleState } from "../domain/reminders";
import { getRepository } from "../repo";

export interface AutomationsView {
  mode: DeliveryMode;
  rules: (RuleState & { info: ReminderInfo; name: string; time: string })[];
  events: (RuleState & { name: string; description: string })[];
  logs: (AutomationLog & { recipientName: string })[];
  emailConfigured: boolean;
}

const NAMES: Record<string, string> = {
  daily_commitment_reminder: "Morning commitments",
  evening_checkin_reminder: "Evening check-in",
  session_reminder: "Session reminder",
  onboarding_reminder: "Finish onboarding",
  weekly_assessment_reminder: "Assessment due",
  mentor_morning_briefing: "Your morning briefing",
  event_new_message: "New message",
  event_portal_update: "Plan updated",
  event_client_activity: "Client activity",
};
export const reminderName = (key: string) => NAMES[key] ?? key;

/** Administrator only. Anyone else gets "not found". */
export async function loadAutomations(viewer: Viewer): Promise<AutomationsView> {
  if (!viewer.isAdmin) notFound();
  const store = await getAutomationStore();
  const repo = await getRepository();
  const [mode, rules, logs, key] = await Promise.all([
    store.getDeliveryMode(),
    store.listRules(),
    store.recentLogs(40),
    getAutomationJobStore().secret("resend_api_key").catch(() => null),
  ]);
  const ids = [...new Set(logs.map((l) => l.recipientId).filter((x): x is string => !!x))];
  const names = new Map((await Promise.all(ids.map((id) => repo.getProfile(id)))).filter((p) => !!p).map((p) => [p!.id, p!.fullName]));
  return {
    mode,
    rules: rules.filter((r) => !(EVENT_KEYS as string[]).includes(r.key)).map((r) => ({ ...r, info: REMINDERS[r.key as ReminderKey], name: reminderName(r.key), time: ruleTime(r) })),
    events: rules.filter((r) => (EVENT_KEYS as string[]).includes(r.key)).map((r) => ({ ...r, ...EVENT_INFO[r.key as EventKey] })),
    logs: logs.map((l) => ({ ...l, recipientName: (l.recipientId && names.get(l.recipientId)) || "Unknown" })),
    emailConfigured: !!key,
  };
}
