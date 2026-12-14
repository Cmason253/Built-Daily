import "server-only";
import { dataMode, env } from "@/lib/config/env";
import { stripeConfigured } from "@/lib/payments/stripe";

/** Public enrollment is open in demo mode (simulated payment) or when Supabase admin + Stripe are configured. */
export async function enrollmentOpen(): Promise<boolean> {
  if (dataMode() === "demo") return true;
  return !!env.SUPABASE_SERVICE_ROLE_KEY && stripeConfigured();
}
