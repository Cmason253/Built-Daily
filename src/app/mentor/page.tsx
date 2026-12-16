import type { Metadata } from "next";
import { CalendarClock, Moon } from "lucide-react";
import Link from "next/link";
import { ClientOverview } from "@/components/mentor/client-overview";
import { OnboardingCard } from "@/components/mentor/onboarding-card";
import { PriorityQueue } from "@/components/mentor/priority-queue";
import { ReviewWorkflow } from "@/components/mentor/review-workflow";
import { ScheduleCard } from "@/components/mentor/schedule-card";
import { StatTiles } from "@/components/mentor/stat-tiles";
import { TasksCard } from "@/components/mentor/tasks-card";
import { countLeadFollowUpsDue } from "@/lib/dal/crm";
import { getMentorDashboard } from "@/lib/dal/mentor";

export const metadata: Metadata = { title: "Command Center" };

export default async function MentorCommandCenter() {
  const d = await getMentorDashboard();
  const leadFollowUps = await countLeadFollowUpsDue(d.viewer);
  const firstName = d.viewer.profile.preferredName ?? d.viewer.profile.fullName.split(" ")[0];
  const firstNames = Object.fromEntries(d.clients.map((c) => [c.id, c.firstName]));
  const clientOptions = d.clients.map((c) => ({ id: c.id, name: c.name }));
  return (
    <div className="space-y-6 animate-fade-up">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{d.dateLabel}</p>
          <h1 className="display mt-2 text-3xl md:text-[2.1rem]">{d.greeting}, {firstName}.</h1>
          <p className="mt-1 text-sm text-muted">
            {d.priorities.length === 0 ? "Nothing needs you right now." : `${d.stats.needsAttention} client${d.stats.needsAttention === 1 ? "" : "s"} need attention · ${d.priorities.length} priorities in today's queue.`}
          </p>
        </div>
      </header>

      {d.isUnavailableToday && (
        <div className="flex items-center gap-3 rounded-xl border border-gold/25 bg-gold-soft px-4 py-3 text-sm text-gold">
          <Moon className="size-4 shrink-0" />
          Today is a scheduled unavailable day. Clients see that responses resume on your next working day.
        </div>
      )}

      {leadFollowUps > 0 && (
        <Link href="/mentor/pipeline" className="flex items-center gap-3 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning hover:border-warning/60">
          <CalendarClock className="size-4 shrink-0" />
          {leadFollowUps} lead{leadFollowUps === 1 ? "" : "s"} to follow up with today. Open the pipeline →
        </Link>
      )}

      <StatTiles d={d} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(340px,1fr)]">
        <PriorityQueue items={d.priorities} now={d.now} hidden={d.hiddenCount} firstNames={firstNames} />
        <div className="min-w-0 space-y-6">
          <ReviewWorkflow d={d} />
          <OnboardingCard rows={d.onboarding} now={d.now} />
          <ScheduleCard d={d} />
          <TasksCard tasks={d.tasks} clients={clientOptions} />
        </div>
      </div>

      <section aria-labelledby="clients-title" className="space-y-3">
        <div className="flex items-end justify-between">
          <h2 id="clients-title" className="display">Client overview</h2>
          <p className="text-xs text-muted">Completion counts only scheduled commitments · rest days & excused items excluded</p>
        </div>
        <ClientOverview clients={d.clients} now={d.now} timezone={d.timezone} />
      </section>
    </div>
  );
}
