import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Email links that carry a token hash (invites, password resets, confirmations).
 *
 * GET only shows a "Continue" page: email security scanners (Outlook Safe Links and others) open
 * every link in an email, and a one-time token verified on GET would be used up before the person
 * taps it. The token is verified only on the POST from that page.
 */
const TYPES: EmailOtpType[] = ["invite", "signup", "recovery", "email_change", "email", "magiclink"];

function safePath(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/login";
}

const LABELS: Partial<Record<EmailOtpType, { title: string; button: string }>> = {
  invite: { title: "Welcome to BUILT DAILY", button: "Continue to set your password" },
  recovery: { title: "Reset your password", button: "Continue" },
  email_change: { title: "Confirm your new email", button: "Confirm email" },
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  if (!tokenHash || !type || !TYPES.includes(type)) {
    return NextResponse.redirect(new URL("/login?link=expired", url.origin));
  }
  const label = LABELS[type] ?? { title: "Confirm it's you", button: "Continue" };
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(label.title)} · BUILT DAILY</title></head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0d0d0d;color:#f5f5f5;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;padding:24px">
<form method="post" action="/auth/confirm" style="width:100%;max-width:400px;background:#1c1c1c;border:1px solid #2c2c2c;border-radius:16px;padding:32px">
<p style="margin:0;letter-spacing:.3em;font-size:11px;color:#c5a76d">BUILT DAILY</p>
<h1 style="font-size:22px;margin:16px 0 8px">${esc(label.title)}</h1>
<p style="font-size:14px;line-height:1.6;color:#9b9b9b;margin:0 0 24px">Tap below to continue. This link works once.</p>
<input type="hidden" name="token_hash" value="${esc(tokenHash)}"><input type="hidden" name="type" value="${esc(type)}">
<input type="hidden" name="next" value="${esc(safePath(url.searchParams.get("next")))}">
<button type="submit" style="width:100%;background:#c5a76d;color:#0d0d0d;border:0;border-radius:10px;padding:14px;font-weight:600;font-size:15px;cursor:pointer">${esc(label.button)}</button>
</form></body></html>`;
  return new NextResponse(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" },
  });
}

export async function POST(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const form = await request.formData();
  const tokenHash = form.get("token_hash");
  const type = form.get("type") as EmailOtpType | null;
  const next = safePath(typeof form.get("next") === "string" ? (form.get("next") as string) : null);
  if (typeof tokenHash === "string" && type && TYPES.includes(type)) {
    const sb = await createSupabaseServerClient();
    const { error } = await sb.auth.verifyOtp({ token_hash: tokenHash, type });
    // 303 so the browser follows with GET.
    if (!error) return NextResponse.redirect(new URL(next, origin), 303);
  }
  return NextResponse.redirect(new URL("/login?link=expired", origin), 303);
}
