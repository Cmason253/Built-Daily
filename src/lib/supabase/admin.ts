import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "../config/env";

/**
 * Service-role client: BYPASSES Row Level Security. Server-only, used solely by the public enrollment
 * flow (applicants have no account yet) and the verified Stripe webhook. Never import from a component,
 * never pass user-controlled table names or filters into it.
 */
export function createSupabaseAdminClient() {
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Supabase service role is not configured");
  }
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
