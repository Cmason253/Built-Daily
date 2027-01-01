"use client";

import { UserX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { setClientRemoved } from "@/server/team-actions";

/** Administrator only: removes a client (login off, hidden, unpaid installments cancelled). Records stay. */
export function RemoveClient({ clientId, name }: { clientId: string; name: string }) {
  const { pending, run } = useAction();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  return (
    <section aria-labelledby="remove-client-title" className="rounded-[var(--radius-card)] border border-danger/30 bg-card p-5">
      <h2 id="remove-client-title" className="text-sm font-semibold">Remove client</h2>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        {name} can no longer sign in, drops off every list and the Crew chat, and any unpaid installments are cancelled in Stripe.
        Payment history and notes are kept, and you can restore them from the Team page.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {confirming ? (
          <>
            <span className="text-xs">Remove {name}?</span>
            <Button size="sm" variant="danger" disabled={pending}
              onClick={() => run(() => setClientRemoved({ clientId, removed: true }), { onSuccess: () => router.push("/mentor") })}>
              {pending ? "Removing…" : "Yes, remove"}
            </Button>
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => setConfirming(false)}>Cancel</Button>
          </>
        ) : (
          <Button size="sm" variant="danger" onClick={() => setConfirming(true)}><UserX /> Remove client</Button>
        )}
      </div>
    </section>
  );
}
