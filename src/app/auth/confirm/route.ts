import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Email links that carry a token hash (invites from enrollment, and any template using
 * {{ .TokenHash }}). Verifies the one-time token server-side and sets the session cookie.
 */
const TYPES: EmailOtpType[] = ["invite", "signup", "recovery", "email_change", "email", "magiclink"];

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const next = url.searchParams.get("next") ?? "/login";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/login";
  if (tokenHash && type && TYPES.includes(type)) {
    const sb = await createSupabaseServerClient();
    const { error } = await sb.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) return NextResponse.redirect(new URL(safeNext, url.origin));
  }
  return NextResponse.redirect(new URL("/login?link=expired", url.origin));
}
