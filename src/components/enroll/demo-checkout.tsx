"use client";
import { CreditCard } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { demoSignIn } from "@/server/auth-actions";
import { completeDemoPayment } from "@/server/enrollment-actions";

/** Demo mode stand-in for Stripe Checkout. Runs the same fulfillment code as the real webhook. */
export function DemoCheckout({ applicationId, amountLabel }: { applicationId: string; amountLabel: string }) {
  const [clientId, setClientId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paying, start] = useTransition();
  const [signInState, signIn, signingIn] = useActionState(demoSignIn, undefined);

  if (clientId) {
    return (
      <div className="space-y-4">
        <p className="rounded-lg border border-success/30 bg-success/5 px-4 py-3 text-sm text-success">Payment received. Your account and program are ready.</p>
        <form action={signIn}>
          <input type="hidden" name="accountId" value={clientId} />
          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={signingIn}>{signingIn ? "Opening…" : "Continue to onboarding"}</Button>
        </form>
        {signInState?.error && <p role="alert" className="text-sm text-danger">{signInState.error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Button
        variant="primary" size="lg" className="w-full" disabled={paying}
        onClick={() => start(async () => {
          setError(null);
          const res = await completeDemoPayment(applicationId);
          if (res.ok) setClientId(res.clientId);
          else setError(res.error);
        })}
      >
        <CreditCard /> {paying ? "Processing…" : `Pay ${amountLabel} (simulated)`}
      </Button>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}
