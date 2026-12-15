"use client";
import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { requestPasswordReset, signInWithPassword, updatePassword } from "@/server/auth-actions";

function Feedback({ state }: { state: { error?: string; message?: string } | undefined }) {
  if (state?.error) return <p role="alert" className="text-sm text-danger">{state.error}</p>;
  if (state?.message) return <p role="status" className="text-sm text-success">{state.message}</p>;
  return null;
}

export function PasswordLogin({ notice }: { notice?: string }) {
  const [state, action, pending] = useActionState(signInWithPassword, undefined);
  return (
    <form action={action} className="space-y-4">
      {notice && <p className="text-sm text-success">{notice}</p>}
      <div className="space-y-1.5"><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required /></div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between"><Label htmlFor="password">Password</Label><Link href="/auth/forgot-password" className="text-xs text-gold hover:underline">Forgot password?</Link></div>
        <Input id="password" name="password" type="password" autoComplete="current-password" required minLength={8} />
      </div>
      <Feedback state={state} />
      <Button type="submit" variant="primary" className="w-full" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</Button>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, undefined);
  return (
    <form action={action} className="space-y-4">
      <div className="space-y-1.5"><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" autoComplete="email" required /></div>
      <Feedback state={state} />
      <Button type="submit" variant="primary" className="w-full" disabled={pending}>{pending ? "Sending…" : "Send reset link"}</Button>
    </form>
  );
}

export function UpdatePasswordForm({ welcome = false, email }: { welcome?: boolean; email?: string | null }) {
  const [state, action, pending] = useActionState(updatePassword, undefined);
  return (
    <form action={action} className="space-y-4">
      {welcome && <input type="hidden" name="welcome" value="1" />}
      {/* Tells iPhone/Safari and other password managers which account the new password belongs to. */}
      {email && <div className="space-y-1.5"><Label htmlFor="username">Account</Label><Input id="username" name="username" type="email" autoComplete="username" value={email} readOnly className="text-muted" /></div>}
      <div className="space-y-1.5"><Label htmlFor="password">New password</Label><Input id="password" name="password" type="password" autoComplete="new-password" required minLength={12} /></div>
      <div className="space-y-1.5"><Label htmlFor="confirm">Confirm password</Label><Input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={12} /></div>
      <Feedback state={state} />
      <Button type="submit" variant="primary" className="w-full" disabled={pending}>{pending ? "Saving…" : welcome ? "Set password & start onboarding" : "Update password"}</Button>
    </form>
  );
}
