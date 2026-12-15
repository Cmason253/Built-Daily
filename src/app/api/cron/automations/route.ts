import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getNow } from "@/lib/config/env";
import { getAutomationJobStore } from "@/lib/automations/store";
import { runAutomations } from "@/server/automations/run";

/**
 * Hourly reminder job, called by Supabase pg_cron. Trust comes only from the bearer token, which lives
 * in Supabase Vault (or CRON_SECRET). Without a configured token the endpoint refuses everything.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const digest = (s: string) => createHash("sha256").update(s).digest();

export async function POST(request: NextRequest) {
  const store = getAutomationJobStore();
  const expected = await store.secret("cron_token");
  const header = request.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!expected || expected.length < 32 || !given || !timingSafeEqual(digest(given), digest(expected))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const result = await runAutomations(getNow(), store);
    return NextResponse.json(result);
  } catch (e) {
    console.error("automations.run failed", e instanceof Error ? e.message.slice(0, 120) : "unknown");
    return NextResponse.json({ error: "run failed" }, { status: 500 });
  }
}
