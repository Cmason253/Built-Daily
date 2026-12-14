"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

/** TOTP enrollment (first time) and verification (every sign-in) for administrators. */
export function MfaForm() {
  const router = useRouter();
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sb = createSupabaseBrowserClient();
    (async () => {
      const { data, error } = await sb.auth.mfa.listFactors();
      if (error) return setError("Could not load authentication factors.");
      const verified = data.totp.find((f) => f.status === "verified");
      if (verified) return setFactorId(verified.id);
      const enrolled = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "BUILT DAILY admin" });
      if (enrolled.error) return setError("Could not start enrollment.");
      setFactorId(enrolled.data.id);
      setQr(enrolled.data.totp.qr_code);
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
    router.replace("/mentor");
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
      <div className="space-y-1.5"><Label htmlFor="code">6-digit code</Label><Input id="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} required /></div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button type="submit" variant="primary" className="w-full" disabled={busy || !factorId}>{busy ? "Verifying…" : "Verify"}</Button>
    </form>
  );
}
