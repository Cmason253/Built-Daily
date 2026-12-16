"use client";
import { BellRing, BookOpen, CalendarRange, CircleDollarSign, Dumbbell, KanbanSquare, LayoutDashboard, Menu, MessageSquare, MessagesSquare, Settings2, UserCog, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/mentor", label: "Command Center", icon: LayoutDashboard, exact: true },
  { href: "/mentor/clients", label: "Clients", icon: Users, exact: false },
  { href: "/mentor/messages", label: "Messages", icon: MessageSquare, exact: false },
  { href: "/mentor/pipeline", label: "Pipeline", icon: KanbanSquare, exact: false },
  { href: "/mentor/finance", label: "Finance", icon: CircleDollarSign, exact: false, adminOnly: true },
  { href: "/mentor/automations", label: "Automations", icon: BellRing, exact: false, adminOnly: true },
  { href: "/mentor/team", label: "Team", icon: UserCog, exact: false, adminOnly: true },
  { href: "/mentor/routines", label: "Routines", icon: CalendarRange, exact: false },
  { href: "/mentor/program", label: "Program", icon: BookOpen, exact: false },
  { href: "/mentor/workouts", label: "Workouts", icon: Dumbbell, exact: false },
  { href: "/mentor/community", label: "Built Daily Chat", icon: MessagesSquare, exact: false },
  { href: "/mentor/settings", label: "Settings", icon: Settings2, exact: false },
];

function NavLinks({ onNavigate, isAdmin, crewUnread, dmUnread }: { onNavigate?: () => void; isAdmin: boolean; crewUnread: number; dmUnread: number }) {
  const path = usePathname();
  return (
    <nav className="space-y-1" aria-label="Mentor">
      {NAV.filter((n) => isAdmin || !("adminOnly" in n && n.adminOnly)).map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? path === href : path.startsWith(href);
        return (
          <Link key={href} href={href} onClick={onNavigate} aria-current={active ? "page" : undefined}
            className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors", active ? "bg-elevated text-fg" : "text-muted hover:bg-elevated/60 hover:text-fg")}>
            <Icon className={cn("size-4", active && "text-gold")} />
            {label}
            {href === "/mentor/community" && crewUnread > 0 && <UnreadBadge count={crewUnread} label={`${crewUnread} new in Built Daily Chat`} />}
            {href === "/mentor/messages" && dmUnread > 0 && <UnreadBadge count={dmUnread} label={`${dmUnread} unread messages`} />}
          </Link>
        );
      })}
    </nav>
  );
}

function UnreadBadge({ count, label }: { count: number; label: string }) {
  return (
    <span className="ml-auto min-w-5 rounded-full bg-[#ff3b30] px-1.5 text-center text-[0.65rem] font-semibold leading-5 text-white" aria-label={label}>
      {count > 99 ? "99+" : count}
    </span>
  );
}

export function MentorSidebar({ footer, isAdmin, crewUnread = 0, dmUnread = 0 }: { footer: React.ReactNode; isAdmin: boolean; crewUnread?: number; dmUnread?: number }) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-surface px-4 py-6 lg:flex">
      <Link href="/mentor" className="px-2"><Logo /></Link>
      <div className="mt-10 flex-1"><NavLinks isAdmin={isAdmin} crewUnread={crewUnread} dmUnread={dmUnread} /></div>
      {footer}
    </aside>
  );
}

export function MentorMobileNav({ footer, isAdmin, crewUnread = 0, dmUnread = 0 }: { footer: React.ReactNode; isAdmin: boolean; crewUnread?: number; dmUnread?: number }) {
  const [open, setOpen] = useState(false);
  const alerts = [dmUnread > 0 && `${dmUnread} unread messages`, crewUnread > 0 && `${crewUnread} new in Built Daily Chat`].filter(Boolean).join(", ");
  return (
    <div className="sticky top-0 z-40 flex items-center justify-between border-b border-line bg-bg/90 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] backdrop-blur lg:hidden">
      <Link href="/mentor"><Logo /></Link>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger className="relative rounded-lg p-2 text-muted hover:text-fg" aria-label={alerts ? `Open navigation, ${alerts}` : "Open navigation"}>
          <Menu className="size-5" />
          {(crewUnread > 0 || dmUnread > 0) && <span className="absolute right-1 top-1 size-2.5 rounded-full bg-[#ff3b30] ring-2 ring-bg" aria-hidden />}
        </DialogTrigger>
        <DialogContent side="left" className="flex flex-col">
          <DialogTitle className="sr-only">Navigation</DialogTitle>
          <Logo />
          <div className="mt-8 flex-1"><NavLinks isAdmin={isAdmin} crewUnread={crewUnread} dmUnread={dmUnread} onNavigate={() => setOpen(false)} /></div>
          {footer}
        </DialogContent>
      </Dialog>
    </div>
  );
}
