import "server-only";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXT_PUBLIC_SUPABASE_URL: z.url().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20).optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20).optional(),
  BUILT_DAILY_DATA_MODE: z.enum(["demo", "supabase"]).optional(),
  BUILT_DAILY_ALLOW_DEMO_IN_PRODUCTION: z.enum(["true", "false"]).optional(),
  DEMO_SESSION_SECRET: z.string().min(32).optional(),
  BUILT_DAILY_FIXED_NOW: z.iso.datetime({ offset: true }).optional(),
  STRIPE_SECRET_KEY: z.string().regex(/^(sk|rk)_(test|live)_[A-Za-z0-9]+$/, "must be a Stripe secret or restricted key").optional(),
  STRIPE_WEBHOOK_SECRET: z.string().regex(/^whsec_[A-Za-z0-9+/=]+$/).optional(),
  /** Live (real-money) Stripe keys are refused unless this is exactly "true". */
  BUILT_DAILY_ALLOW_LIVE_PAYMENTS: z.enum(["true", "false"]).optional(),
  NEXT_PUBLIC_SITE_URL: z.url().optional(),
  /** Stripe Tax. Prices are always tax-exclusive (tax added on top); "true" turns on calculation at checkout. */
  STRIPE_TAX_ENABLED: z.enum(["true", "false"]).optional(),
  /** Product tax code for the mentorship, from Stripe's tax code list (chosen with the accountant). */
  STRIPE_TAX_CODE: z.string().regex(/^txcd_\d{8}$/, "must be a Stripe tax code like txcd_12345678").optional(),
  /** Claude API key for AI routine drafts. Unset = the AI draft button explains it isn't configured. */
  ANTHROPIC_API_KEY: z.string().min(20).optional(),
});

const blankToUndefined = (v: string | undefined) => (v === undefined || v.trim() === "" ? undefined : v);

function readEnv() {
  const raw = Object.fromEntries(Object.keys(schema.shape).map((k) => [k, blankToUndefined(process.env[k])]));
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    // Never print values — only which keys are invalid.
    const keys = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid environment configuration: ${keys}`);
  }
  return parsed.data;
}

export const env = readEnv();

export type DataMode = "demo" | "supabase";

export function dataMode(): DataMode {
  const hasSupabase = !!(env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const mode: DataMode = env.BUILT_DAILY_DATA_MODE ?? (hasSupabase ? "supabase" : "demo");
  if (mode === "supabase" && !hasSupabase) {
    throw new Error("BUILT_DAILY_DATA_MODE=supabase requires NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY");
  }
  if (mode === "demo" && env.NODE_ENV === "production" && env.BUILT_DAILY_ALLOW_DEMO_IN_PRODUCTION !== "true") {
    throw new Error(
      "Demo mode is disabled in production. Configure Supabase, or set BUILT_DAILY_ALLOW_DEMO_IN_PRODUCTION=true for a private preview.",
    );
  }
  return mode;
}

/** Current time. Can be pinned for deterministic demos/tests outside production. */
export function getNow(): Date {
  if (env.BUILT_DAILY_FIXED_NOW && env.NODE_ENV !== "production") return new Date(env.BUILT_DAILY_FIXED_NOW);
  return new Date();
}
