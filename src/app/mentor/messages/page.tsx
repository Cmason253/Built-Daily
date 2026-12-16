import { ChevronRight, MessageSquare } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { getNow } from "@/lib/config/env";
import { requireStaff } from "@/lib/auth/viewer";
import { loadInbox } from "@/lib/dal/inbox";
import { formatDayLabel, formatTime } from "@/lib/domain/dates";
import { initialsOf } from "@/lib/domain/summary";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Messages" };

export default async function MessagesPage() {
  const viewer = await requireStaff();
  const rows = await loadInbox();
  const now = getNow();
  const tz = viewer.profile.timezone;
  const unread = rows.reduce((n, r) => n + r.unread, 0);
  return (
    <div className="-mx-4 -my-6 min-h-[calc(100dvh-62px-env(safe-area-inset-top))] bg-black px-4 py-5 text-white animate-fade-up md:mx-auto md:my-0 md:min-h-0 md:max-w-2xl md:rounded-2xl md:border md:border-white/10">
      <header className="px-1">
        <h1 className="text-[34px] font-bold leading-tight tracking-tight">Messages</h1>
        <p className="mt-0.5 text-[13px] text-white/45">{unread ? `${unread} unread from clients` : "You're all caught up"}</p>
      </header>
      {rows.length === 0 ? <div className="mt-6"><EmptyState icon={MessageSquare} title="No clients yet" /></div> : (
        <ul className="mt-3">
          {rows.map((r) => {
            const label = r.last ? formatDayLabel(r.last.createdAt, tz, now) : "";
            const when = r.last ? (label === "Today" ? formatTime(r.last.createdAt, tz) : label) : "";
            return (
              <li key={r.clientId}>
                <Link href={`/mentor/messages/${r.clientId}`} className="group flex items-center gap-2.5 py-2.5 pl-0 pr-1 active:bg-white/5" data-testid="inbox-row">
                  <span className="grid w-3 shrink-0 place-items-center">
                    {r.unread > 0 && <span className="size-2.5 rounded-full bg-[#0a84ff]" aria-label={`${r.unread} unread`} />}
                  </span>
                  <span className="grid size-12 shrink-0 place-items-center rounded-full bg-gradient-to-b from-[#a4a9b6] to-[#858a96] text-[15px] font-semibold text-white" aria-hidden>{initialsOf(r.name)}</span>
                  <div className="min-w-0 flex-1 border-b border-white/10 pb-2.5 group-last:border-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-[16px] font-semibold">{r.name}</p>
                      <span className="flex shrink-0 items-center text-[14px] text-white/45">{when}<ChevronRight className="ml-0.5 size-4 text-white/30" /></span>
                    </div>
                    <p className={cn("line-clamp-2 text-[14px] leading-[18px]", r.unread ? "text-white/80" : "text-white/45")}>
                      {r.last ? `${r.last.fromClient ? "" : "You: "}${r.last.body}` : "No messages yet"}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
