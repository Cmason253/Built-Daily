import { BookOpen, CalendarClock, ClipboardCheck, MessageSquare, Target, Video } from "lucide-react";
import { itemProgress } from "@/components/program/week-view";
import type { Metadata } from "next";
import Link from "next/link";
import { CommitmentItem } from "@/components/client/commitment-item";
import { EveningCheckin } from "@/components/client/evening-checkin";
import { ProgressRing } from "@/components/ui/progress";
import { getClientHome } from "@/lib/dal/client";
import { ASSESSMENT_KINDS, currentAssessment } from "@/lib/domain/assessments";
import { formatDateKey, formatDayLabel, formatTime } from "@/lib/domain/dates";
import { PILLAR_LABELS } from "@/lib/domain/types";

export const metadata: Metadata = { title: "Today" };

const PILLAR_LINE: Record<string, string> = { mind: "Discipline & reflection", body: "Strength & recovery", purpose: "Work, family & direction", faith: "Optional faith practice" };

export default async function ClientHomePage() {
  const h = await getClientHome();
  const s = h.summary;
  const now = new Date(h.now);
  const tz = h.data.profile.timezone;
  const latestFromMentor = [...h.data.messages].filter((m) => m.senderId !== h.viewer.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const latestNote = [...h.data.notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const assessment = currentAssessment(h.data.assessments, h.today);
  const thisWeek = s.position?.started && !s.position.finished ? h.data.programWeeks.find((w) => w.weekNumber === s.position!.week) : undefined;
  const weekProgress = thisWeek ? itemProgress(thisWeek, h.data.weekItemCompletions ?? []) : null;
  const primaryGoals = h.data.goals.filter((g) => g.status === "active").slice(0, 3);

  return (
    <div className="space-y-6 animate-fade-up">
      <section>
        <p className="eyebrow">{s.position ? `Week ${s.position.week} of ${s.position.totalWeeks} · ${s.weekTitle}` : "Welcome"}</p>
        <h1 className="display mt-2 text-[1.75rem] leading-tight">{h.greeting}, {s.firstName}.</h1>
        <p className="mt-1 font-serif text-lg italic text-gold/90">Better is built daily.</p>
      </section>

      <section className="flex items-center gap-5 rounded-2xl border border-line bg-card p-5">
        <ProgressRing value={h.weekPct} label={`Last 7 days: ${h.weekPct ?? 0}% of commitments complete`}>
          <span className="display tabular text-lg">{h.weekPct ?? 0}%</span>
        </ProgressRing>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm">Last 7 days</p>
          <p className="text-xs text-muted">{s.todayCompleted} of {s.todayScheduled} done today</p>
          {s.position && <p className="text-xs text-muted">{s.position.daysRemaining} days remaining in your program</p>}
        </div>
      </section>

      <section aria-labelledby="today-title" className="space-y-5">
        <h2 id="today-title" className="display">Today&apos;s commitments</h2>
        {h.todayByPillar.length === 0 && <p className="text-sm text-muted">Nothing scheduled today. Rest is part of the work.</p>}
        {h.todayByPillar.map((g) => (
          <div key={g.pillar}>
            <div className="mb-2 flex items-baseline justify-between">
              <p className="eyebrow !text-gold">{PILLAR_LABELS[g.pillar]}</p>
              <p className="text-[0.7rem] text-subtle">{PILLAR_LINE[g.pillar]}</p>
            </div>
            <ul className="space-y-2">{g.items.map((i) => <CommitmentItem key={i.habit.id} item={i} date={h.today} />)}</ul>
          </div>
        ))}
      </section>

      <section className="grid gap-3">
        {assessment && (
          <Link href={`/client/assessment/${assessment.id}`} className="flex items-center justify-between gap-4 rounded-2xl border border-gold/30 bg-gold-soft p-5 hover:border-gold/60">
            <div>
              <p className="eyebrow flex items-center gap-2"><ClipboardCheck className="size-3.5" /> {ASSESSMENT_KINDS[assessment.kind].label} self-assessment</p>
              <p className="mt-2 text-sm">Two minutes, eight quick ratings.</p>
              <p className="text-xs text-muted">{assessment.daysUntilDue > 0 ? `Due ${formatDateKey(assessment.dueDate)}` : assessment.daysUntilDue === 0 ? "Due today" : "Ready when you are"}</p>
            </div>
            <span className="shrink-0 rounded-lg bg-gold px-3 py-2 text-xs font-semibold text-[#0d0d0d]">Start</span>
          </Link>
        )}
        {thisWeek && (
          <Link href="/client/program" className="block rounded-2xl border border-line bg-card p-5 hover:border-line-strong">
            <p className="eyebrow flex items-center gap-2"><BookOpen className="size-3.5" /> Week {thisWeek.weekNumber} · {thisWeek.title}</p>
            <p className="mt-2 text-xs text-muted">{thisWeek.focusAreas.slice(0, 3).join(" · ")}</p>
            {weekProgress && weekProgress.total > 0 && <p className="mt-2 text-sm">{weekProgress.done} of {weekProgress.total} assignments & action items done</p>}
          </Link>
        )}
        <div className="rounded-2xl border border-line bg-card p-5">
          <p className="eyebrow flex items-center gap-2"><CalendarClock className="size-3.5" /> Next mentorship session</p>
          {s.nextSession ? (
            <div className="mt-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm">{formatDayLabel(s.nextSession.startsAt, tz, now)} · {formatTime(s.nextSession.startsAt, tz)}</p>
                <p className="text-xs text-muted">45 minutes with {h.mentor?.preferredName ?? h.mentor?.fullName ?? "your mentor"}</p>
              </div>
              {s.nextSession.meetingUrl && <a href={s.nextSession.meetingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-gold px-3 py-2 text-xs font-semibold text-[#0d0d0d]"><Video className="size-3.5" /> Join</a>}
            </div>
          ) : <p className="mt-3 text-sm text-muted">Not scheduled yet.</p>}
        </div>

        {(latestFromMentor || latestNote) && (
          <Link href="/client/mentor" className="block rounded-2xl border border-line bg-card p-5 hover:border-line-strong">
            <p className="eyebrow flex items-center gap-2"><MessageSquare className="size-3.5" /> From your mentor</p>
            <p className="mt-3 line-clamp-3 text-sm text-fg/90">{(latestFromMentor ?? latestNote)!.body}</p>
          </Link>
        )}

        <Link href="/client/goals" className="block rounded-2xl border border-line bg-card p-5 hover:border-line-strong">
          <p className="eyebrow flex items-center gap-2"><Target className="size-3.5" /> Primary goals</p>
          <ul className="mt-3 space-y-2 text-sm">{primaryGoals.map((g) => <li key={g.id} className="flex justify-between gap-3"><span>{g.title}</span><span className="tabular text-xs text-muted">{g.progressPct}%</span></li>)}</ul>
        </Link>
      </section>

      <EveningCheckin existing={h.todayCheckin} />
    </div>
  );
}
