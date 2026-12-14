import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function EmptyState({ icon: Icon, title, description, className, children }: { icon: LucideIcon; title: string; description?: string; className?: string; children?: React.ReactNode }) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-xl border border-dashed border-line px-6 py-10 text-center", className)}>
      <Icon className="mb-3 size-6 text-gold" />
      <p className="display text-sm">{title}</p>
      {description && <p className="mt-1 max-w-xs text-xs text-muted">{description}</p>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}
