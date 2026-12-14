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
