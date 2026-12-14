"use client";
import { ArrowRight, Loader2 } from "lucide-react";
import { useActionState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { demoSignIn } from "@/server/auth-actions";
import { initialsOf } from "@/lib/domain/summary";

export function DemoLogin({ accounts }: { accounts: { id: string; name: string; role: string }[] }) {
  const [state, action, pending] = useActionState(demoSignIn, undefined);
  return (
    <form action={action} className="space-y-2">
      {accounts.map((a, i) => (
        <button
          key={a.id}
          type="submit"
          name="accountId"
          value={a.id}
          disabled={pending}
          className={`group flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors cursor-pointer disabled:opacity-60 ${i === 0 ? "border-gold/40 bg-gold-soft hover:border-gold" : "border-line bg-card hover:border-line-strong"}`}
        >
          <Avatar initials={initialsOf(a.name)} size="sm" />
          <span className="flex-1">
            <span className="block text-sm font-medium">{a.name}</span>
            <span className="block text-xs text-muted">{a.role}</span>
          </span>
          {pending ? <Loader2 className="size-4 animate-spin text-muted" /> : <ArrowRight className="size-4 text-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-gold" />}
        </button>
      ))}
      {state?.error && <p role="alert" className="pt-2 text-sm text-danger">{state.error}</p>}
    </form>
  );
}
