import Link from "next/link";
import { cn } from "@/lib/utils";

/** Workouts / Nutrition switch at the top of the client's Body pages. */
export function BodyTabs({ active }: { active: "training" | "nutrition" }) {
  const tabs = [{ key: "training", href: "/client/training", label: "Workouts" }, { key: "nutrition", href: "/client/nutrition", label: "Nutrition" }] as const;
  return (
    <nav aria-label="Body" className="flex rounded-xl border border-line bg-surface p-1 text-sm">
      {tabs.map((t) => (
        <Link key={t.key} href={t.href} aria-current={active === t.key ? "page" : undefined}
          className={cn("flex-1 rounded-lg py-2 text-center", active === t.key ? "bg-elevated text-gold" : "text-muted hover:text-fg")}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
