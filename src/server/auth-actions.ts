"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { DEMO_SESSION_COOKIE, DEMO_SESSION_TTL_SECONDS, signDemoSession } from "@/lib/auth/demo-session";
import { demoSecret, getViewer, homePathFor } from "@/lib/auth/viewer";
import { dataMode, env } from "@/lib/config/env";
import { getRepository } from "@/lib/repo";
import { rateLimit } from "@/lib/security/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; message?: string } | undefined;

async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

async function limited(scope: string, limit = 10, windowMs = 10 * 60_000) {
  return !rateLimit(`${scope}:${await clientIp()}`, limit, windowMs).ok;
}

const cookieBase = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: env.NODE_ENV === "production",
  path: "/",
};

/** Demo mode only: sign in as one of the fictional accounts. */
export async function demoSignIn(_: AuthState, formData: FormData): Promise<AuthState> {
  if (dataMode() !== "demo") return { error: "Demo sign-in is not available." };
  // The e2e suite signs in more often than a person would; it raises this cap for its own dev server.
  const demoLimit = Math.min(1000, Math.max(1, Number(process.env.BUILT_DAILY_DEMO_LOGIN_LIMIT) || 30));
  if (await limited("demo-login", demoLimit)) return { error: "Too many attempts. Try again in a few minutes." };
  const parsed = z.uuid().safeParse(formData.get("accountId"));
  if (!parsed.success) return { error: "Choose an account." };
  const repo = await getRepository();
  const profile = await repo.getProfile(parsed.data);
  if (!profile) return { error: "Account not found." };
  const token = await signDemoSession(profile.id, demoSecret());
  (await cookies()).set(DEMO_SESSION_COOKIE, token, { ...cookieBase, maxAge: DEMO_SESSION_TTL_SECONDS });
  redirect(profile.roles.includes("mentor") || profile.roles.includes("super_admin") ? "/mentor" : "/client");
}

const credentials = z.object({ email: z.string().trim().toLowerCase().pipe(z.email().max(320)), password: z.string().min(8).max(200) });

export async function signInWithPassword(_: AuthState, formData: FormData): Promise<AuthState> {
  if (dataMode() !== "supabase") return { error: "Password sign-in requires Supabase configuration." };
  if (await limited("login")) return { error: "Too many attempts. Try again in a few minutes." };
  const parsed = credentials.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: "Enter a valid email and password." };
  const sb = await createSupabaseServerClient();
  const { error } = await sb.auth.signInWithPassword(parsed.data);
  // Generic message: never reveal whether the email exists. Rate limiting is safe to name.
  if (error?.code === "over_request_rate_limit" || error?.status === 429) return { error: "Too many attempts. Try again in a few minutes." };
  if (error) {
    console.warn("sign-in failed", error.code ?? "unknown"); // code only, never the email
    return { error: "Email or password is incorrect. Tip: if your phone filled the password in, it may be an old one. Use Forgot password, and save the new one when your phone offers." };
  }
  const viewer = await getViewer();
  redirect(viewer ? homePathFor(viewer) : "/login");
}

export async function requestPasswordReset(_: AuthState, formData: FormData): Promise<AuthState> {
  if (dataMode() !== "supabase") return { error: "Password reset requires Supabase configuration." };
  if (await limited("reset", 5)) return { error: "Too many attempts. Try again later." };
  const email = z.email().safeParse(formData.get("email"));
  const generic = { message: "If an account exists for that email, a reset link is on its way." };
  if (!email.success) return generic;
  const sb = await createSupabaseServerClient();
  const origin = (await headers()).get("origin") ?? "";
  await sb.auth.resetPasswordForEmail(email.data, { redirectTo: `${origin}/auth/callback?next=/auth/update-password` });
  return generic;
}

export async function updatePassword(_: AuthState, formData: FormData): Promise<AuthState> {
  if (dataMode() !== "supabase") return { error: "Not available in demo mode." };
  const p = z
    .object({ password: z.string().min(12, "Use at least 12 characters.").max(200), confirm: z.string() })
    .refine((v) => v.password === v.confirm, { message: "Passwords do not match." })
    .safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Invalid password." };
  const sb = await createSupabaseServerClient();
  const { error } = await sb.auth.updateUser({ password: p.data.password });
  // Accounts with two-factor must confirm their code before changing the password.
  if (error?.code === "insufficient_aal") redirect("/auth/mfa?next=/auth/update-password");
  if (error) return { error: "Could not update password. The reset link may have expired." };
  // New clients arriving from their invite keep their session and go straight to onboarding.
  if (formData.get("welcome") === "1") redirect("/client");
  redirect("/login?reset=1");
}

export async function signOut() {
  if (dataMode() === "demo") {
    (await cookies()).delete(DEMO_SESSION_COOKIE);
  } else {
    const sb = await createSupabaseServerClient();
    await sb.auth.signOut();
  }
  redirect("/login");
}
