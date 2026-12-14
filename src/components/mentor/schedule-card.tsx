import { CalendarClock, Video } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDayLabel, formatTime } from "@/lib/domain/dates";
import type { MentorDashboard } from "@/lib/dal/mentor";

export function ScheduleCard({ d }: { d: MentorDashboard }) {
  const now = new Date(d.now);
  return (
    <Card>
      <CardHeader><CardTitle>Upcoming sessions</CardTitle><span className="text-xs text-muted">Next 7 days</span></CardHeader>
      <CardContent>
        {d.schedule.length === 0 ? (
          <EmptyState icon={CalendarClock} title="No sessions scheduled" />
        ) : (
          <ul className="space-y-2">
            {d.schedule.map((a) => (
              <li key={a.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5">
                <div className="w-28 shrink-0">
                  <p className="text-[0.65rem] uppercase tracking-[0.14em] text-gold">{formatDayLabel(a.startsAt, d.timezone, now)}</p>
                  <p className="tabular text-sm">{formatTime(a.startsAt, d.timezone)}</p>
                </div>
                <Link href={`/mentor/clients/${a.clientId}`} className="min-w-0 flex-1 truncate text-sm hover:text-gold">{a.clientName}</Link>
                <Link href={`/mentor/clients/${a.clientId}/session`} className="rounded-md px-2 py-1 text-xs text-muted hover:bg-elevated hover:text-gold" aria-label={`Prepare session with ${a.clientName}`}>Prepare</Link>
                {a.meetingUrl && (
                  <a href={a.meetingUrl} target="_blank" rel="noopener noreferrer" className="rounded-md p-1.5 text-muted hover:text-gold" aria-label={`Join meeting with ${a.clientName}`}><Video className="size-4" /></a>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
