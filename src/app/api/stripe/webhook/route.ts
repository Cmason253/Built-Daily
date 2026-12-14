import { NextResponse, type NextRequest } from "next/server";
import { getEnrollmentStore } from "@/lib/enrollment/store";
import { stripeConfigured, verifyWebhook } from "@/lib/payments/stripe";
import { handleStripeEvent } from "@/server/enrollment/fulfillment";

/**
 * Stripe webhook. Trust comes ONLY from the signature (STRIPE_WEBHOOK_SECRET); the body is never
 * trusted before verification. Each event is claimed once (stripe_events) so retries are harmless.
 * A 500 makes Stripe retry; a 2xx means "done or not ours".
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!stripeConfigured()) return NextResponse.json({ error: "not configured" }, { status: 503 });
  const raw = await request.text();
  let event;
  try {
    event = verifyWebhook(raw, request.headers.get("stripe-signature"));
  } catch {
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }

  const store = await getEnrollmentStore();
  if (!(await store.claimEvent(event.id, event.type, event.livemode))) {
    return NextResponse.json({ received: true, duplicate: true });
  }
  try {
    const outcome = await handleStripeEvent(store, event);
    await store.finishEvent(event.id, outcome);
    return NextResponse.json({ received: true, outcome });
  } catch (e) {
    const reason = e instanceof Error ? e.message.slice(0, 200) : "error";
    // Log the event id and type only, never payload contents.
    console.error("stripe webhook failed", event.id, event.type, reason);
    await store.finishEvent(event.id, "failed", reason);
    return NextResponse.json({ error: "processing failed" }, { status: 500 });
  }
}
