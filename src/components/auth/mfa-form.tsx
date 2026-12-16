"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

/** TOTP enrollment (first time) and verification (every sign-in) for mentors and administrators. */
/** Only same-site paths we expect after a code: back to the password reset, otherwise the dashboard. */
const ALLOWED_NEXT = new Set(["/auth/update-password"]);

export function MfaForm({ next }: { next?: string }) {
  const router = useRouter();
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const started = useRef(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (started.current) return; // effects run twice in development; enroll once
    started.current = true;
    const sb = createSupabaseBrowserClient();
    (async () => {
      const { data, error } = await sb.auth.mfa.listFactors();
      if (error) return setError("Could not load authentication factors.");
      const verified = data.totp.find((f) => f.status === "verified");
      if (verified) return setFactorId(verified.id);
      // An abandoned enrollment leaves an unverified factor that blocks a new one; clear it first.
      for (const f of data.all.filter((x) => x.factor_type === "totp" && x.status === "unverified")) {
        await sb.auth.mfa.unenroll({ factorId: f.id });
      }
      const enrolled = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "BUILT DAILY" });
      if (enrolled.error) return setError("Could not start enrollment.");
      setFactorId(enrolled.data.id);
      setQr(enrolled.data.totp.qr_code);
      setSecret(enrolled.data.totp.secret);
    })();
  }, []);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!factorId) return;
    setBusy(true);
    setError(null);
    const sb = createSupabaseBrowserClient();
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    setBusy(false);
    if (error) return setError("That code didn't work. Try the current code.");
    router.replace(next && ALLOWED_NEXT.has(next) ? next : "/mentor");
    router.refresh();
  }

  return (
    <form onSubmit={verify} className="space-y-4">
      {qr && (
        <div className="rounded-xl border border-line bg-white p-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL from Supabase */}
          <img src={qr} alt="Scan with your authenticator app" className="mx-auto size-48" />
        </div>
      )}
      {secret && (
        <details className="rounded-xl border border-line bg-surface p-3 text-sm">
          <summary className="cursor-pointer text-muted">Can&apos;t scan? Enter this key instead</summary>
          <p className="mt-2 break-all font-mono text-xs tracking-wider text-fg" aria-label="Setup key">{secret}</p>
          <p className="mt-1 text-xs text-muted">In your authenticator app choose &quot;Enter a setup key&quot;, time-based.</p>
        </details>
      )}
      <div className="space-y-1.5"><Label htmlFor="code">6-digit code</Label><Input id="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} required /></div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button type="submit" variant="primary" className="w-full" disabled={busy || !factorId}>{busy ? "Verifying…" : "Verify"}</Button>
    </form>
  );
}
