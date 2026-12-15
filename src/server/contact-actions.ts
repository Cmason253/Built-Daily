"use server";

import { headers } from "next/headers";
import { ContactUserError, saveContactMessage } from "@/lib/contact/store";
import { contactSchema, type ContactInput } from "@/lib/domain/contact";
import { rateLimit } from "@/lib/security/rate-limit";

export type ContactResult = { ok: true } | { ok: false; error: string };

async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

/** Public contact form: validate → rate-limit → save as a lead + admin task. Message text is never logged. */
export async function sendContactMessage(input: ContactInput): Promise<ContactResult> {
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form." };
  if (parsed.data.website) return { ok: true }; // honeypot filled: pretend success, store nothing
  if (!rateLimit(`contact:${await clientIp()}`, 5, 10 * 60_000).ok) {
    return { ok: false, error: "You've sent a few messages already. Please try again in a few minutes." };
  }
  try {
    await saveContactMessage(parsed.data);
    return { ok: true };
  } catch (e) {
    if (e instanceof ContactUserError) return { ok: false, error: e.message };
    console.error("[contact] submit failed", e instanceof Error ? e.message : "unknown");
    return { ok: false, error: "Something went wrong sending your message. Please try again." };
  }
}
