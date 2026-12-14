"use client";
import { Dumbbell, Home, LineChart, Target, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/client", label: "Home", icon: Home },
  { href: "/client/training", label: "Training", icon: Dumbbell },
  { href: "/client/goals", label: "Goals", icon: Target },
  { href: "/client/progress", label: "Progress", icon: LineChart },
  { href: "/client/mentor", label: "Mentor", icon: UserRound },
];

export function BottomNav({ unread }: { unread: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Client" className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur">
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = href === "/client" ? path === href : path.startsWith(href);
          return (
            <li key={href}>
              <Link href={href} aria-current={active ? "page" : undefined} className={cn("relative flex flex-col items-center gap-1 py-2.5 text-[0.65rem] tracking-wide", active ? "text-gold" : "text-muted hover:text-fg")}>
                <Icon className="size-5" strokeWidth={active ? 2.2 : 1.7} />
                {label}
                {label === "Mentor" && unread > 0 && <span className="absolute right-[26%] top-1.5 size-2 rounded-full bg-gold" aria-label={`${unread} new`} />}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
