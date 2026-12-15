import "server-only";
import { after } from "next/server";
import webpush from "web-push";
import { dataMode, env } from "@/lib/config/env";
import { getAutomationJobStore } from "@/lib/automations/store";
import { routeNotification, timeBucket, type EventKey } from "@/lib/domain/reminders";
import { sendEmail } from "@/lib/email/send";
import { getNotifyJobStore } from "@/lib/notify/store";
import { demoRepository } from "@/lib/repo/demo";
import { createSupabaseRepository } from "@/lib/repo/supabase";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Instant notifications: a push to the recipient's devices and a short email. Content-free by design —
 * "You have a new message", never the message, a check-in or a note (lock screens and inboxes get seen).
 * Runs after the response (next/server `after`) so a slow mail or push service never slows the app,
 * and never throws into the action that triggered it.
 */
export interface NotifyEvent {
  rule: EventKey;
  recipientId: string;
  audience: "client" | "mentor";
  title: string;
  body: string;
  /** Path inside the app, e.g. /client/mentor */
  path: string;
  /** Collapses repeats: one email per key (callers add a time bucket for throttling). */
  dedupeKey: string;
  /** Push even when the email was throttled (messages: yes; plan updates: no). */
  pushEveryTime?: boolean;
}

const SITE = () => (env.NEXT_PUBLIC_SITE_URL ?? "https://www.built-daily.app").replace(/\/$/, "");

export { timeBucket };

/** Runs after the response is sent; errors are logged by name only and never reach the caller. */
export function runLater(task: () => Promise<unknown>) {
  const safe = () => task().catch((e) => console.error("notify failed", e instanceof Error ? e.name : "unknown"));
  try {
    after(safe);
  } catch {
    void safe(); // outside a request (scripts)
  }
}

/** Fire-and-forget from a server action. */
export function notifyLater(event: NotifyEvent) {
  runLater(() => deliver(event));
}

export async function deliver(e: NotifyEvent): Promise<{ push: number; email: "sent" | "preview" | "skipped" | "throttled" | "failed" | null }> {
  const automations = getAutomationJobStore();
  const notify = getNotifyJobStore();
  const [mode, rules] = await Promise.all([automations.getDeliveryMode(), automations.listRules()]);
  if (!rules.find((r) => r.key === e.rule)?.enabled) return { push: 0, email: null };
  const route = routeNotification(mode, e.audience);
  const url = `${SITE()}${e.path}`;

  // Email first: its claim decides whether this is a repeat inside the throttle window.
  let email: "sent" | "preview" | "skipped" | "throttled" | "failed" | null = null;
  let fresh = true;
  if (route.email) {
    const logId = await automations.claim({ ruleKey: e.rule, recipientId: e.recipientId, idempotencyKey: `${e.rule}:${e.recipientId}:${e.dedupeKey}`, subject: e.title, channel: "email" });
    if (!logId) {
      fresh = false;
      email = "throttled";
    } else if (!(await notify.emailUpdates(e.recipientId))) {
      await automations.finish(logId, "skipped", "recipient turned email updates off");
      email = "skipped";
    } else {
      const repo = dataMode() === "demo" ? demoRepository : await createSupabaseRepository(createSupabaseAdminClient());
      const recipient = await repo.getProfile(e.recipientId);
      const to = route.email === "recipient" ? recipient?.email : (await automations.adminEmails())[0];
      const key = await automations.secret("resend_api_key");
      if (!to || !key) {
        await automations.finish(logId, "skipped", !to ? "no recipient address" : "email not configured");
        email = "skipped";
      } else {
        const preview = route.email === "admin";
        const name = recipient?.fullName ?? "client";
        const err = await sendEmail(key, {
          to,
          subject: preview ? `[Preview for ${name}] ${e.title}` : e.title,
          lines: [e.body],
          link: url,
          linkLabel: "Open BUILT DAILY",
          banner: preview ? `Preview: in live mode this goes to ${name}. Switch modes under Automations.` : undefined,
          footer: `Don't want these emails? Turn them off in Settings: ${SITE()}${e.audience === "client" ? "/client/settings" : "/mentor/settings"}`,
        }, `${e.rule}:${e.recipientId}:${e.dedupeKey}`);
        await automations.finish(logId, err ? "failed" : preview ? "preview" : "sent", err);
        email = err ? "failed" : preview ? "preview" : "sent";
      }
    }
  }

  let push = 0;
  if (route.push && (fresh || e.pushEveryTime)) push = await sendPush(e.recipientId, { title: e.title, body: e.body, url: e.path });
  return { push, email };
}

/** Sends to every device the user turned on. Returns how many accepted it. */
export async function sendPush(userId: string, payload: { title: string; body: string; url: string }): Promise<number> {
  const notify = getNotifyJobStore();
  const [subs, publicKey, privateKey] = await Promise.all([
    notify.listSubscriptions(userId),
    notify.vapidPublicKey(),
    getAutomationJobStore().secret("vapid_private_key"),
  ]);
  if (!subs.length || !publicKey || !privateKey) return 0;
  const body = JSON.stringify(payload);
  let ok = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, {
          vapidDetails: { subject: "mailto:hello@built-daily.app", publicKey, privateKey },
          TTL: 60 * 60 * 24,
          urgency: "normal",
          timeout: 10_000,
        });
        ok++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await notify.dropEndpoint(s.endpoint); // device unsubscribed
      }
    }),
  );
  return ok;
}
