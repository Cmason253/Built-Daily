"use client";
import { useTransition } from "react";
import { toast } from "sonner";

type Result = { ok: true; message?: string } | { ok: false; error: string };

/** Runs a server action in a transition and reports success/error with a toast. */
export function useAction() {
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<Result>, opts?: { undo?: () => Promise<Result>; onSuccess?: () => void }) =>
    start(async () => {
      try {
        const res = await fn();
        if (res.ok) {
          opts?.onSuccess?.();
          if (res.message)
            toast.success(res.message, opts?.undo ? { action: { label: "Undo", onClick: () => void opts.undo!().then((r) => !r.ok && toast.error(r.error)) } } : undefined);
        } else toast.error(res.error);
      } catch {
        toast.error("Connection problem. Please try again.");
      }
    });
  return { pending, run };
}
