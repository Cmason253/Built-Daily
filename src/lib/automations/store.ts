import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dataMode } from "@/lib/config/env";
import { ALL_RULE_KEYS, EVENT_KEYS, parseDeliveryMode, type DeliveryMode, type RuleKey, type RuleState } from "@/lib/domain/reminders";
import { DEMO_IDS } from "@/lib/demo/seed";
import { demoDb } from "@/lib/repo/demo";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const ENV_SECRET = { cron_token: "CRON_SECRET", resend_api_key: "RESEND_API_KEY", vapid_private_key: "VAPID_PRIVATE_KEY" } as const;

export type LogStatus = "queued" | "sent" | "failed" | "skipped" | "preview";

export interface AutomationLog {
  id: string;
  ruleKey: RuleKey;
  recipientId: string | null;
  status: LogStatus;
  subject: string | null;
  error: string | null;
  createdAt: string;
}

export interface AutomationStore {
  getDeliveryMode(): Promise<DeliveryMode>;
  setDeliveryMode(mode: DeliveryMode): Promise<void>;
  listRules(): Promise<RuleState[]>;
  updateRule(key: RuleKey, patch: { enabled?: boolean; time?: string }): Promise<void>;
  /** Claims an idempotency key. False if it was already used (the message went, or is going, already). */
  claim(input: { ruleKey: RuleKey; recipientId: string; idempotencyKey: string; subject: string; channel: "email" | "push" }): Promise<string | null>;
  finish(logId: string, status: LogStatus, error?: string | null): Promise<void>;
  recentLogs(limit: number): Promise<AutomationLog[]>;
  /** Email addresses of super admins — preview mail goes here. */
  adminEmails(): Promise<string[]>;
  adminIds(): Promise<string[]>;
  /** Vault/env secrets for the job. */
  secret(name: "cron_token" | "resend_api_key" | "vapid_private_key"): Promise<string | null>;
}

// ---------------------------------------------------------------------------
// Demo (in memory)
// ---------------------------------------------------------------------------

interface DemoAutomationState {
  mode: DeliveryMode;
  rules: Map<RuleKey, RuleState>;
  logs: (AutomationLog & { idempotencyKey: string })[];
}
const g = globalThis as unknown as { __bdAutomations?: DemoAutomationState };
function demoState(): DemoAutomationState {
  if (!g.__bdAutomations) {
    g.__bdAutomations = { mode: "preview", rules: new Map(ALL_RULE_KEYS.map((key) => [key, { key, enabled: (EVENT_KEYS as string[]).includes(key), config: {} }])), logs: [] };
  }
  return g.__bdAutomations;
}

const demoStore: AutomationStore = {
  async getDeliveryMode() {
    return demoState().mode;
  },
  async setDeliveryMode(mode) {
    demoState().mode = mode;
  },
  async listRules() {
    return [...demoState().rules.values()].map((r) => ({ ...r, config: { ...r.config } }));
  },
  async updateRule(key, patch) {
    const r = demoState().rules.get(key);
    if (!r) return;
    if (patch.enabled !== undefined) r.enabled = patch.enabled;
    if (patch.time !== undefined) r.config.time = patch.time;
  },
  async claim(input) {
    const s = demoState();
    if (s.logs.some((l) => l.idempotencyKey === input.idempotencyKey)) return null;
    const id = crypto.randomUUID();
    s.logs.push({ id, ruleKey: input.ruleKey, recipientId: input.recipientId, status: "queued", subject: input.subject, error: null, createdAt: new Date().toISOString(), idempotencyKey: input.idempotencyKey });
    return id;
  },
  async finish(logId, status, error) {
    const l = demoState().logs.find((x) => x.id === logId);
    if (l) Object.assign(l, { status, error: error ?? null });
  },
  async recentLogs(limit) {
    return [...demoState().logs].reverse().slice(0, limit).map((l) => ({ id: l.id, ruleKey: l.ruleKey, recipientId: l.recipientId, status: l.status, subject: l.subject, error: l.error, createdAt: l.createdAt }));
  },
  async adminEmails() {
    const p = demoDb().profiles.find((x) => x.id === DEMO_IDS.mentor);
    return p ? [p.email] : [];
  },
  async adminIds() {
    return [DEMO_IDS.mentor];
  },
  async secret(name) {
    return process.env[ENV_SECRET[name]] || null;
  },
};

// ---------------------------------------------------------------------------
// Supabase
// ---------------------------------------------------------------------------

function supabaseStore(sb: SupabaseClient): AutomationStore {
  return {
    async getDeliveryMode() {
      const { data } = await sb.from("application_settings").select("value").eq("key", "automations.delivery_mode").maybeSingle();
      return parseDeliveryMode(data?.value);
    },
    async setDeliveryMode(mode) {
      const { error } = await sb.from("application_settings").upsert({ key: "automations.delivery_mode", value: mode });
      if (error) throw new Error(`delivery mode update failed: ${error.code}`);
    },
    async listRules() {
      const { data, error } = await sb.from("automation_rules").select("key, enabled, config").in("key", ALL_RULE_KEYS);
      if (error) throw new Error(`rules load failed: ${error.code}`);
      const byKey = new Map((data ?? []).map((r) => [r.key as RuleKey, r]));
      return ALL_RULE_KEYS.map((key) => {
        const r = byKey.get(key);
        return { key, enabled: !!r?.enabled, config: (r?.config as RuleState["config"]) ?? {} };
      });
    },
    async updateRule(key, patch) {
      const update: Record<string, unknown> = {};
      if (patch.enabled !== undefined) update.enabled = patch.enabled;
      if (patch.time !== undefined) {
        const { data } = await sb.from("automation_rules").select("config").eq("key", key).single();
        update.config = { ...((data?.config as object) ?? {}), time: patch.time };
      }
      const { error } = await sb.from("automation_rules").update(update).eq("key", key);
      if (error) throw new Error(`rule update failed: ${error.code}`);
    },
    async claim(input) {
      const { data: rule } = await sb.from("automation_rules").select("id").eq("key", input.ruleKey).single();
      const { data, error } = await sb
        .from("automation_logs")
        .insert({ rule_id: rule?.id ?? null, recipient_id: input.recipientId, idempotency_key: input.idempotencyKey, status: "queued", channel: input.channel, subject: input.subject.slice(0, 200), scheduled_for: new Date().toISOString() })
        .select("id")
        .single();
      if (error) {
        if (error.code === "23505") return null; // already claimed
        throw new Error(`log insert failed: ${error.code}`);
      }
      return data.id as string;
    },
    async finish(logId, status, error) {
      await sb.from("automation_logs").update({ status, error: error ? error.slice(0, 300) : null, sent_at: status === "sent" || status === "preview" ? new Date().toISOString() : null }).eq("id", logId);
    },
    async recentLogs(limit) {
      const { data, error } = await sb
        .from("automation_logs")
        .select("id, recipient_id, status, subject, error, created_at, automation_rules(key)")
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw new Error(`logs load failed: ${error.code}`);
      return (data ?? []).map((l) => ({
        id: l.id,
        ruleKey: ((l.automation_rules as unknown as { key: RuleKey } | null)?.key ?? "daily_commitment_reminder") as RuleKey,
        recipientId: l.recipient_id,
        status: l.status as LogStatus,
        subject: l.subject,
        error: l.error,
        createdAt: l.created_at,
      }));
    },
    async adminEmails() {
      const { data: roles } = await sb.from("user_roles").select("user_id").eq("role", "super_admin");
      const ids = (roles ?? []).map((r) => r.user_id);
      if (!ids.length) return [];
      const { data } = await sb.from("profiles").select("email").in("id", ids);
      return (data ?? []).map((p) => p.email).filter(Boolean);
    },
    async adminIds() {
      const { data } = await sb.from("user_roles").select("user_id").eq("role", "super_admin");
      return (data ?? []).map((r) => r.user_id as string);
    },
    async secret(name) {
      const fromEnv = process.env[ENV_SECRET[name]];
      if (fromEnv) return fromEnv;
      const { data } = await sb.rpc("automation_secret", { p_name: name });
      return (data as string | null) ?? null;
    },
  };
}

/** Store acting as the signed-in administrator (RLS: admin only). */
export async function getAutomationStore(): Promise<AutomationStore> {
  return dataMode() === "demo" ? demoStore : supabaseStore(await createSupabaseServerClient());
}

/** Store for the scheduled job (service role — the job has no user). */
export function getAutomationJobStore(): AutomationStore {
  return dataMode() === "demo" ? demoStore : supabaseStore(createSupabaseAdminClient());
}
