import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getNow } from "@/lib/config/env";
import { getAutomationJobStore } from "@/lib/automations/store";
import { runCommitmentReminders } from "@/server/automations/commitment-reminders";

/** Every-5-minutes commitment reminder job (Supabase pg_cron). Same bearer token as the hourly job. */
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
    return NextResponse.json(await runCommitmentReminders(getNow(), store));
  } catch (e) {
    console.error("commitment reminders failed", e instanceof Error ? e.message.slice(0, 120) : "unknown");
    return NextResponse.json({ error: "run failed" }, { status: 500 });
  }
}
