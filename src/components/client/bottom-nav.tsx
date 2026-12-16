"use client";
import { Dumbbell, Home, LineChart, MessagesSquare, Target, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/client", label: "Home", icon: Home },
  { href: "/client/training", label: "Training", icon: Dumbbell },
  { href: "/client/goals", label: "Goals", icon: Target },
  { href: "/client/progress", label: "Progress", icon: LineChart },
  { href: "/client/community", label: "Chat", icon: MessagesSquare },
  { href: "/client/mentor", label: "Mentor", icon: UserRound },
];

export function BottomNav({ unread, crewUnread = 0 }: { unread: number; crewUnread?: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Client" className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur">
      <ul className="mx-auto grid max-w-lg grid-cols-6">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = href === "/client" ? path === href : path.startsWith(href) || (href === "/client/training" && path.startsWith("/client/nutrition"));
          return (
            <li key={href}>
              <Link href={href} aria-current={active ? "page" : undefined} className={cn("relative flex flex-col items-center gap-1 py-2.5 text-[0.65rem] tracking-wide", active ? "text-gold" : "text-muted hover:text-fg")}>
                <Icon className="size-5" strokeWidth={active ? 2.2 : 1.7} />
                {label}
                {label === "Mentor" && unread > 0 && <span className="absolute right-[26%] top-1.5 size-2 rounded-full bg-gold" aria-label={`${unread} new`} />}
                {label === "Chat" && crewUnread > 0 && (
                  <span className="absolute right-[18%] top-1 min-w-4 rounded-full bg-[#ff3b30] px-1 text-center text-[0.6rem] font-semibold leading-4 text-white" aria-label={`${crewUnread} new in Crew`}>
                    {crewUnread > 99 ? "99+" : crewUnread}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
