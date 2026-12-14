import { LogOut } from "lucide-react";
import { signOut } from "@/server/auth-actions";
import { cn } from "@/lib/utils";

export function SignOutButton({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <form action={signOut}>
      <button type="submit" className={cn("inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-muted hover:text-fg cursor-pointer", className)}>
        <LogOut className="size-3.5" />
        {!compact && "Sign out"}
      </button>
    </form>
  );
}
