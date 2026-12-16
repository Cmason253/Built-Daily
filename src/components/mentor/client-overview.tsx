import { MessageSquare, Users } from "lucide-react";
import Link from "next/link";
import { PctText, StatusBadge } from "@/components/shared/status";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress";
import { formatDateKey, formatDayLabel, formatTime } from "@/lib/domain/dates";
import type { ClientSummary } from "@/lib/domain/summary";

function lastCheckinLabel(c: ClientSummary, now: Date) {
  if (!c.lastCheckin) return "—";
  return formatDayLabel(c.lastCheckin.submittedAt, c.timezone, now);
}

export function ClientOverview({ clients, now: nowIso, timezone }: { clients: ClientSummary[]; now: string; timezone: string }) {
  const now = new Date(nowIso);
  if (clients.length === 0) return <EmptyState icon={Users} title="No active clients" description="Clients appear here after enrollment and onboarding." />;
  return (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-x-auto rounded-[var(--radius-card)] border border-line bg-card lg:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-[0.65rem] uppercase tracking-[0.14em] text-muted">
              <th className="px-5 py-3 font-medium">Client</th>
              <th className="px-3 py-3 font-medium">Program</th>
              <th className="px-3 py-3 font-medium">Habits 7d</th>
              <th className="px-3 py-3 font-medium">Fitness 7d</th>
              <th className="px-3 py-3 font-medium">Prof. goals</th>
              <th className="px-3 py-3 font-medium">Last check-in</th>
              <th className="px-3 py-3 font-medium">Next session</th>
              <th className="px-3 py-3 font-medium"><span className="sr-only">Unread</span><MessageSquare className="size-3.5" /></th>
              <th className="px-5 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {clients.map((c) => (
              <tr key={c.id} className="group border-b border-line last:border-0 hover:bg-elevated/40" data-testid="client-row">
                <td className="px-5 py-3">
                  <Link href={`/mentor/clients/${c.id}`} className="flex items-center gap-3">
                    <Avatar initials={c.initials} src={c.avatarUrl} size="sm" />
                    <span className="min-w-0">
                      <span className="block font-medium group-hover:text-gold">{c.name}</span>
                      <span className="block max-w-[220px] truncate text-xs text-muted">{c.occupation}</span>
                    </span>
                  </Link>
                </td>
                <td className="px-3 py-3">
                  {c.position ? (
                    <div className="w-28">
                      <div className="flex justify-between text-xs"><span>Week {c.position.week}/{c.position.totalWeeks}</span><span className="text-muted">{c.position.daysRemaining}d left</span></div>
                      <ProgressBar value={c.position.elapsedPct} className="mt-1.5" label="Program progress" />
                    </div>
                  ) : <span className="text-muted">—</span>}
                </td>
                <td className="px-3 py-3"><PctText value={c.completion7d} /></td>
                <td className="px-3 py-3"><PctText value={c.body7d} /></td>
                <td className="px-3 py-3"><PctText value={c.professionalGoalPct} /></td>
                <td className="px-3 py-3 text-xs">{lastCheckinLabel(c, now)}{c.missedCheckinDays >= 2 && <span className="ml-1 text-warning">· {c.missedCheckinDays}d gap</span>}</td>
                <td className="px-3 py-3 text-xs">{c.nextSession ? <>{formatDayLabel(c.nextSession.startsAt, timezone, now)} · {formatTime(c.nextSession.startsAt, timezone)}</> : "—"}</td>
                <td className="px-3 py-3 tabular">{c.unreadMessages ? <span className="rounded-full bg-gold px-1.5 py-0.5 text-[0.65rem] font-semibold text-[#0d0d0d]">{c.unreadMessages}</span> : <span className="text-subtle">0</span>}</td>
                <td className="px-5 py-3"><StatusBadge status={c.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile / tablet cards */}
      <ul className="grid gap-3 sm:grid-cols-2 lg:hidden">
        {clients.map((c) => (
          <li key={c.id}>
            <Link href={`/mentor/clients/${c.id}`} className="block rounded-[var(--radius-card)] border border-line bg-card p-4 hover:border-line-strong" data-testid="client-card">
              <div className="flex items-center gap-3">
                <Avatar initials={c.initials} src={c.avatarUrl} size="sm" />
                <div className="min-w-0 flex-1"><p className="truncate font-medium">{c.name}</p><p className="truncate text-xs text-muted">{c.position ? `Week ${c.position.week} · ${c.position.daysRemaining}d left` : c.occupation}</p></div>
                <StatusBadge status={c.status} />
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-xs">
                <div><dt className="text-muted">Habits</dt><dd><PctText value={c.completion7d} /></dd></div>
                <div><dt className="text-muted">Fitness</dt><dd><PctText value={c.body7d} /></dd></div>
                <div><dt className="text-muted">Unread</dt><dd className="tabular">{c.unreadMessages}</dd></div>
              </dl>
              <p className="mt-3 text-xs text-muted">Next: {c.nextSession ? `${formatDayLabel(c.nextSession.startsAt, timezone, now)} ${formatTime(c.nextSession.startsAt, timezone)}` : "—"} · Check-in {c.lastCheckin ? formatDateKey(c.lastCheckin.date) : "—"}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
