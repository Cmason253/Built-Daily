import { CalendarClock, CircleDollarSign, Gauge, MessageSquare, Repeat, TriangleAlert, Users } from "lucide-react";
import type { MentorDashboard } from "@/lib/dal/mentor";
import { cn, formatCurrency } from "@/lib/utils";

function Tile({ icon: Icon, label, value, hint, accent }: { icon: React.ElementType; label: string; value: React.ReactNode; hint?: string; accent?: boolean }) {
  return (
    <div className={cn("rounded-[var(--radius-card)] border bg-card p-4", accent ? "border-gold/35" : "border-line")}>
      <div className="flex items-center gap-2 text-muted">
        <Icon className={cn("size-3.5", accent && "text-gold")} />
        <span className="text-[0.65rem] uppercase tracking-[0.16em]">{label}</span>
      </div>
      <p className="display tabular mt-3 text-2xl">{value}</p>
      {hint && <p className="mt-1 text-[0.7rem] text-subtle">{hint}</p>}
    </div>
  );
}

export function StatTiles({ d }: { d: MentorDashboard }) {
  const s = d.stats;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-7">
      <Tile icon={Users} label="Active clients" value={s.activeClients} />
      <Tile icon={TriangleAlert} label="Need attention" value={s.needsAttention} accent={s.needsAttention > 0} hint="High/medium priorities or flagged" />
      <Tile icon={CalendarClock} label="Sessions · 7 days" value={s.upcomingSessions7d} />
      <Tile icon={MessageSquare} label="Unread messages" value={s.unreadMessages} accent={s.unreadMessages > 0} />
      <Tile icon={Gauge} label="Weekly accountability" value={s.weeklyAccountabilityPct === null ? "—" : `${s.weeklyAccountabilityPct}%`} hint="Scheduled commitments, last 7 days" />
      {d.finance && (
        <>
          <Tile icon={CircleDollarSign} label="Mentorship revenue" value={formatCurrency(d.finance.mentorshipCollectedMtdCents)} hint={`Collected this month · ${formatCurrency(d.finance.contractedOutstandingCents)} contracted`} />
          <Tile icon={Repeat} label="Monthly recurring" value={formatCurrency(d.finance.mrrCents)} hint="Membership not launched" />
        </>
      )}
    </div>
  );
}
