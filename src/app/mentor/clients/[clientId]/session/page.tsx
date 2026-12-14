import { AlertCircle, ArrowLeft, CalendarClock, Dumbbell, MessageSquare, NotebookPen, Video } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CompletionBars } from "@/components/charts/charts";
import { SessionRunner } from "@/components/mentor/session-runner";
import { WeekItemsList } from "@/components/program/week-view";
import { PctText } from "@/components/shared/status";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress";
import { getClientDetail } from "@/lib/dal/mentor";
import { describeSchedule } from "@/lib/domain/accountability";
import { addDays, formatDateKey, formatDayLabel, formatTime, startOfWeek } from "@/lib/domain/dates";
import { pickSessionAppointment, upcomingMilestones } from "@/lib/domain/session";
import { PILLAR_LABELS } from "@/lib/domain/types";

export const metadata: Metadata = { title: "Session workspace" };

export default async function SessionPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const d = await getClientDetail(clientId);
  const { data, summary: s } = d;
  const now = new Date(d.now);
  const tz = d.mentorTimezone;
  const sessions = data.sessions ?? [];
  const appointment = pickSessionAppointment(data.appointments, sessions, now);
  const session = appointment
    ? sessions.find((x) => x.appointmentId === appointment.id) ?? null
    : sessions.find((x) => !x.appointmentId && (x.status === "in_progress" || (x.status === "completed" && !x.summaryApprovedAt))) ?? null;
  const previous = sessions
    .filter((x) => x.status === "completed" && x.summaryApprovedAt && x.id !== session?.id)
    .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""))[0];
  const sessionNotes = session ? data.notes.filter((n) => n.sessionId === session.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : [];
  const recentNotes = data.notes.filter((n) => !session || n.sessionId !== session.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3);

  const reflections = [...data.checkins].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);
  const openRequests = data.checkins.filter((c) => c.mentorCheckinRequested && !c.mentorAcknowledgedAt);
  const milestones = upcomingMilestones(data.goals, s.today);
  const workouts = data.workouts.filter((w) => w.performedOn >= addDays(s.today, -7)).sort((a, b) => b.performedOn.localeCompare(a.performedOn));
  const bigThree = data.bigThree?.find((b) => b.weekStart === startOfWeek(s.today));
  const live = data.habits.filter((h) => h.isActive && (!h.endDate || h.endDate >= s.today));

  return (
    <div className="space-y-6 animate-fade-up">
      <Link href={`/mentor/clients/${clientId}`} className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg"><ArrowLeft className="size-3.5" /> {s.name}</Link>
      <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="eyebrow">Session workspace{s.position ? ` · Week ${s.position.week} of ${s.position.totalWeeks}` : ""}</p>
          <h1 className="display mt-1 text-2xl">{s.firstName}{s.weekTitle ? ` — ${s.weekTitle}` : ""}</h1>
          <p className="mt-1 text-sm text-muted">
            {appointment ? `${formatDayLabel(appointment.startsAt, tz, now)} · ${formatTime(appointment.startsAt, tz)} · 45-minute mentorship call` : "No mentorship call scheduled — you can still run an ad-hoc session."}
          </p>
        </div>
        {appointment?.meetingUrl && session?.status !== "completed" && (
          <Button asChild variant="secondary"><a href={appointment.meetingUrl} target="_blank" rel="noopener noreferrer"><Video /> Join meeting</a></Button>
        )}
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(360px,1fr)]">
        <div className="order-2 space-y-6 xl:order-1">
          <Card>
            <CardHeader><div><CardTitle>Since last session</CardTitle><CardDescription>Scheduled commitments only.</CardDescription></div></CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-4 gap-3">
                {([["All", s.completion7d], ["Mind", s.mind7d], ["Body", s.body7d], ["Purpose", s.purpose7d]] as const).map(([l, v]) => (
                  <div key={l} className="rounded-xl bg-surface p-3"><p className="text-[0.6rem] uppercase tracking-[0.14em] text-muted">{l} · 7d</p><p className="display mt-1 text-lg"><PctText value={v} /></p></div>
                ))}
              </div>
              <CompletionBars ariaLabel="Daily completion, last 14 days" data={d.series14.map((p) => ({ label: formatDateKey(p.date, { day: "numeric" }), pct: p.pct }))} />
            </CardContent>
          </Card>

          {(openRequests.length > 0 || s.unreadMessages > 0 || s.overdueAssessment) && (
            <Card>
              <CardHeader><CardTitle>Outstanding questions</CardTitle></CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm">
                  {openRequests.map((c) => <li key={c.id} className="flex gap-2"><AlertCircle className="mt-0.5 size-4 shrink-0 text-gold" /> Requested a check-in on {formatDateKey(c.date)}{c.challenge ? ` — “${c.challenge}”` : ""}</li>)}
                  {s.unreadMessages > 0 && <li className="flex gap-2"><MessageSquare className="mt-0.5 size-4 shrink-0 text-gold" /> {s.unreadMessages} unread message{s.unreadMessages > 1 ? "s" : ""}</li>}
                  {s.overdueAssessment && <li className="flex gap-2"><CalendarClock className="mt-0.5 size-4 shrink-0 text-gold" /> Self-assessment {s.overdueAssessment.daysOverdue} days overdue</li>}
                </ul>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader><CardTitle>Daily reflections</CardTitle><span className="text-xs text-muted">Client-reported</span></CardHeader>
            <CardContent>
              {reflections.length === 0 ? <EmptyState icon={NotebookPen} title="No check-ins this week" /> : (
                <ul className="divide-y divide-line">
                  {reflections.map((c) => (
                    <li key={c.id} className="py-3 text-sm first:pt-0">
                      <p className="text-xs text-muted">{formatDateKey(c.date, { weekday: "short", month: "short", day: "numeric" })}</p>
                      {c.wentWell && <p className="mt-1"><span className="text-muted">Went well:</span> {c.wentWell}</p>}
                      {c.challenge && <p><span className="text-muted">Challenge:</span> {c.challenge}</p>}
                      {c.tomorrowFocus && <p><span className="text-muted">Focus:</span> {c.tomorrowFocus}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Goals &amp; milestones</CardTitle><Link href={`/mentor/clients/${clientId}/goals`} className="text-xs text-muted hover:text-fg">Open goals</Link></CardHeader>
            <CardContent className="space-y-4">
              {data.goals.filter((g) => g.status === "active").map((g) => (
                <div key={g.id}>
                  <div className="flex justify-between gap-3 text-sm"><span>{g.title}</span><span className="text-[0.6rem] uppercase tracking-[0.14em] text-gold">{PILLAR_LABELS[g.pillar]}</span></div>
                  <div className="mt-1.5 flex items-center gap-3"><ProgressBar value={g.progressPct} label={`${g.title} progress`} /><span className="tabular text-xs text-muted">{g.progressPct}%</span></div>
                </div>
              ))}
              {milestones.length > 0 && (
                <div className="border-t border-line pt-3">
                  <p className="eyebrow mb-2">Due in the next two weeks</p>
                  <ul className="space-y-1 text-sm">{milestones.map((m) => <li key={m.id} className="flex justify-between gap-2"><span>{m.title} <span className="text-xs text-muted">· {m.goal}</span></span><span className="text-xs text-muted">{formatDateKey(m.dueDate!)}</span></li>)}</ul>
                </div>
              )}
              {bigThree && bigThree.items.length > 0 && (
                <div className="border-t border-line pt-3">
                  <p className="eyebrow mb-2">This week&apos;s Big Three</p>
                  <ol className="space-y-1 text-sm">{bigThree.items.map((b, i) => <li key={i} className={b.done ? "text-muted line-through" : ""}>{i + 1}. {b.text}</li>)}</ol>
                </div>
              )}
            </CardContent>
          </Card>

          {(() => {
            const week = s.position?.started ? data.programWeeks.find((w) => w.weekNumber === s.position!.week) : undefined;
            if (!week) return null;
            return (
              <Card>
                <CardHeader>
                  <div><CardTitle>Week {week.weekNumber} plan · {week.title}</CardTitle><CardDescription>{week.focusAreas.join(" · ")}</CardDescription></div>
                  <Button asChild size="sm" variant="ghost"><Link href={`/mentor/clients/${s.id}/program`}>Edit</Link></Button>
                </CardHeader>
                <CardContent className="space-y-3">
                  <WeekItemsList week={week} completions={(data.weekItemCompletions ?? []).filter((c) => c.weekNumber === week.weekNumber)} />
                  {week.mentorNotes && <p className="rounded-lg border border-line bg-surface p-3 text-xs text-muted"><span className="text-fg">Private note:</span> {week.mentorNotes}</p>}
                </CardContent>
              </Card>
            );
          })()}

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Recent training</CardTitle></CardHeader>
              <CardContent>
                {workouts.length === 0 ? <EmptyState icon={Dumbbell} title="No workouts in 7 days" /> : (
                  <ul className="divide-y divide-line text-sm">{workouts.map((w) => <li key={w.id} className="flex justify-between gap-2 py-2"><span>{w.title}</span><span className="text-xs text-muted">{formatDateKey(w.performedOn)} · {w.durationMinutes} min</span></li>)}</ul>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Commitments</CardTitle><Link href={`/mentor/clients/${clientId}/commitments`} className="text-xs text-muted hover:text-fg">Manage</Link></CardHeader>
              <CardContent>
                <ul className="space-y-1.5 text-sm">{live.map((h) => <li key={h.id} className="flex justify-between gap-2"><span className="min-w-0 truncate">{h.title}</span><span className="shrink-0 text-xs text-muted">{describeSchedule(h.daysOfWeek, h.oneTimeDate)}</span></li>)}</ul>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader><CardTitle>Last session</CardTitle>{previous?.completedAt && <span className="text-xs text-muted">{formatDayLabel(previous.completedAt, tz, now)}</span>}</CardHeader>
            <CardContent className="space-y-3">
              {previous?.summaryDraft ? <div className="whitespace-pre-wrap rounded-xl bg-surface p-4 text-sm leading-relaxed">{previous.summaryDraft}</div> : <p className="text-sm text-muted">No earlier session summary.</p>}
              {recentNotes.length > 0 && (
                <ul className="space-y-2">{recentNotes.map((n) => <li key={n.id} className="rounded-xl border border-line px-3 py-2 text-sm"><p className="text-[0.6rem] uppercase tracking-[0.14em] text-muted">{n.visibility === "private" ? "Private note" : n.visibility === "summary" ? "Summary note" : "Shared note"} · {formatDayLabel(n.createdAt, tz, now)}</p><p className="mt-0.5 whitespace-pre-wrap">{n.body}</p></li>)}</ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="order-1 xl:order-2">
          <Card className="xl:sticky xl:top-6">
            <CardHeader><CardTitle>{session?.status === "completed" ? "After the call" : session?.status === "in_progress" ? "In session" : "Run the session"}</CardTitle></CardHeader>
            <CardContent>
              <SessionRunner clientId={clientId} clientName={s.name} firstName={s.firstName} today={s.today} faithEnabled={data.clientProfile.faithCommitmentsEnabled}
                appointmentId={appointment?.id ?? null} session={session} notes={sessionNotes} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
