import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dataMode } from "@/lib/config/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface PushSubscriptionRecord {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface NotifyStore {
  listSubscriptions(userId: string): Promise<PushSubscriptionRecord[]>;
  saveSubscription(userId: string, sub: PushSubscriptionRecord, userAgent: string | null): Promise<void>;
  deleteSubscription(userId: string, endpoint: string): Promise<void>;
  /** Job-side cleanup when the push service says the subscription is gone. */
  dropEndpoint(endpoint: string): Promise<void>;
  emailUpdates(userId: string): Promise<boolean>;
  setEmailUpdates(userId: string, on: boolean): Promise<void>;
  vapidPublicKey(): Promise<string | null>;
}

// ---------------------------------------------------------------------------
// Demo (in memory)
// ---------------------------------------------------------------------------
const g = globalThis as unknown as { __bdNotify?: { subs: (PushSubscriptionRecord & { userId: string })[]; emailOff: Set<string> } };
const demo = () => (g.__bdNotify ??= { subs: [], emailOff: new Set() });

const demoStore: NotifyStore = {
  async listSubscriptions(userId) {
    return demo().subs.filter((s) => s.userId === userId).map(({ endpoint, p256dh, auth }) => ({ endpoint, p256dh, auth }));
  },
  async saveSubscription(userId, sub) {
    const d = demo();
    d.subs = d.subs.filter((s) => s.endpoint !== sub.endpoint);
    d.subs.push({ ...sub, userId });
  },
  async deleteSubscription(userId, endpoint) {
    demo().subs = demo().subs.filter((s) => !(s.userId === userId && s.endpoint === endpoint));
  },
  async dropEndpoint(endpoint) {
    demo().subs = demo().subs.filter((s) => s.endpoint !== endpoint);
  },
  async emailUpdates(userId) {
    return !demo().emailOff.has(userId);
  },
  async setEmailUpdates(userId, on) {
    if (on) demo().emailOff.delete(userId);
    else demo().emailOff.add(userId);
  },
  async vapidPublicKey() {
    return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null;
  },
};

// ---------------------------------------------------------------------------
// Supabase
// ---------------------------------------------------------------------------
function supabaseStore(sb: SupabaseClient): NotifyStore {
  return {
    async listSubscriptions(userId) {
      const { data, error } = await sb.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", userId);
      if (error) throw new Error(`push subs load failed: ${error.code}`);
      return data ?? [];
    },
    async saveSubscription(userId, sub, userAgent) {
      // A browser re-subscribing (or a shared device changing hands) replaces the old row.
      await sb.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
      const { error } = await sb.from("push_subscriptions").insert({ user_id: userId, ...sub, user_agent: userAgent?.slice(0, 300) ?? null });
      if (error) throw new Error(`push sub save failed: ${error.code}`);
    },
    async deleteSubscription(userId, endpoint) {
      await sb.from("push_subscriptions").delete().eq("user_id", userId).eq("endpoint", endpoint);
    },
    async dropEndpoint(endpoint) {
      await sb.from("push_subscriptions").delete().eq("endpoint", endpoint);
    },
    async emailUpdates(userId) {
      const { data } = await sb.from("notification_preferences").select("email_updates").eq("user_id", userId).maybeSingle();
      return data?.email_updates ?? true;
    },
    async setEmailUpdates(userId, on) {
      const { error } = await sb.from("notification_preferences").upsert({ user_id: userId, email_updates: on, updated_at: new Date().toISOString() });
      if (error) throw new Error(`prefs save failed: ${error.code}`);
    },
    async vapidPublicKey() {
      if (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      const { data } = await sb.from("application_settings").select("value").eq("key", "push.vapid_public_key").maybeSingle();
      return typeof data?.value === "string" ? data.value : null;
    },
  };
}

/** Acting as the signed-in user (RLS: own rows only). */
export async function getNotifyStore(): Promise<NotifyStore> {
  return dataMode() === "demo" ? demoStore : supabaseStore(await createSupabaseServerClient());
}

/** Service role, for sending to other people. */
export function getNotifyJobStore(): NotifyStore {
  return dataMode() === "demo" ? demoStore : supabaseStore(createSupabaseAdminClient());
}
