import { ArrowLeft, BookOpen, CalendarClock, CalendarRange, ClipboardList, Dumbbell, ListChecks, MessageSquare, Plus, Salad, Target, Video } from "lucide-react";
import { RemoveClient } from "@/components/mentor/remove-client";
import type { Metadata } from "next";
import Link from "next/link";
import { AssessmentCompare } from "@/components/assessments/assessment-compare";
import { CompletionBars } from "@/components/charts/charts";
import { CheckinList, MarkReadButton, NotesPanel, StatusSelect } from "@/components/mentor/client-controls";
import { BeforeCurrent, BodyStatsRow } from "@/components/body/body-panel";
import { IntakeCard } from "@/components/mentor/intake-card";
import { MessageComposer } from "@/components/mentor/message-composer";
import { PriorityQueue } from "@/components/mentor/priority-queue";
import { AddTaskDialog } from "@/components/mentor/tasks-card";
import { PctText } from "@/components/shared/status";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress";
import { WorkoutPlanCard } from "@/components/workouts/plan-card";
import { loadBody } from "@/lib/dal/body";
import { loadClientNutrition } from "@/lib/dal/nutrition";
import { loadClientWorkouts } from "@/lib/dal/workouts";
import { mealSchedule } from "@/lib/domain/nutrition";
import { formatHhmm } from "@/lib/domain/routine";
import { routineWorkoutGaps } from "@/lib/domain/workouts";
import { getClientDetail } from "@/lib/dal/mentor";
import { indexCompletions, itemsForDay } from "@/lib/domain/accountability";
import { ASSESSMENT_KINDS } from "@/lib/domain/assessments";
import { addDays, formatDateKey, formatDayLabel, formatTime, toDateKey } from "@/lib/domain/dates";
import { PILLAR_LABELS } from "@/lib/domain/types";
import { formatCurrency } from "@/lib/utils";

export const metadata: Metadata = { title: "Client profile" };

export default async function ClientProfilePage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const d = await getClientDetail(clientId);
  const [body, workouts, nutrition] = await Promise.all([loadBody(d.viewer, clientId, d.data.clientProfile.weightFeaturesEnabled), loadClientWorkouts(d.viewer, clientId), loadClientNutrition(d.viewer, clientId)]);
  const { data, summary: s } = d;
  const now = new Date(d.now);
  const tz = d.mentorTimezone;
  const idx = indexCompletions(data.completions);
  const yesterday = addDays(s.today, -1);
  const commitmentDays = [s.today, yesterday].map((day) => ({ day, items: itemsForDay(data.habits, idx, data.restDays, day) }));
  const recentCheckins = [...data.checkins].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const messages = [...data.messages].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6);
  const firstName = s.firstName;

  return (
    <div className="space-y-6 animate-fade-up">
      <Link href="/mentor" className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg"><ArrowLeft className="size-3.5" /> Command Center</Link>

      {/* Header */}
      <header className="flex flex-col gap-5 rounded-[var(--radius-card)] border border-line bg-card p-5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <Avatar initials={s.initials} src={s.avatarUrl} size="lg" />
          <div>
            <h1 className="display text-2xl">{s.name}</h1>
            <p className="text-sm text-muted">{s.occupation}</p>
            <p className="mt-1 text-xs text-gold">{s.position && !s.position.started && data.enrollment ? `Program starts ${formatDateKey(data.enrollment.startDate)}${data.onboarding && !data.onboarding.completedAt ? " · onboarding in progress" : ""}` : s.position ? `Week ${s.position.week} of ${s.position.totalWeeks} · ${s.weekTitle} · ${s.position.daysRemaining} days remaining` : "Not enrolled"}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusSelect clientId={s.id} status={s.status} />
          <Button asChild size="sm" variant="primary"><Link href={`/mentor/clients/${s.id}/session`}><Video /> Session workspace</Link></Button>
          <Button asChild size="sm" variant="secondary"><Link href={`/mentor/clients/${s.id}/program`}><BookOpen /> Program</Link></Button>
          <MessageComposer clientId={s.id} clientName={s.name} firstName={firstName}><Button size="sm" variant="secondary"><MessageSquare /> Message</Button></MessageComposer>
          <AddTaskDialog clients={[{ id: s.id, name: s.name }]} defaultClientId={s.id}><Button size="sm" variant="secondary"><Plus /> Add priority</Button></AddTaskDialog>
        </div>
      </header>

      {/* Key numbers */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        {[
          ["All commitments · 7d", <PctText key="a" value={s.completion7d} />],
          ["Mind · 7d", <PctText key="m" value={s.mind7d} />],
          ["Body · 7d", <PctText key="b" value={s.body7d} />],
          ["Purpose · 7d", <PctText key="p" value={s.purpose7d} />],
          ["Professional goals", <PctText key="g" value={s.professionalGoalPct} />],
          ["Today", <span key="t" className="tabular">{s.todayCompleted}/{s.todayScheduled}</span>],
        ].map(([label, value]) => (
          <div key={label as string} className="rounded-xl border border-line bg-card p-4">
            <p className="text-[0.65rem] uppercase tracking-[0.14em] text-muted">{label}</p>
            <p className="display mt-2 text-xl">{value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)]">
        <div className="min-w-0 space-y-6">
          {d.priorities.length > 0 && (
            <PriorityQueue title="Open priorities" items={d.priorities} now={d.now} hidden={{ completed: 0, snoozed: 0 }} firstNames={{ [s.id]: firstName }} />
          )}

          <Card>
            <CardHeader><div><CardTitle>Accountability</CardTitle><CardDescription>Only scheduled commitments count. Rest days and excused items are excluded.</CardDescription></div></CardHeader>
            <CardContent className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div>
                <p className="eyebrow mb-2">Last 14 days</p>
                <CompletionBars ariaLabel="Daily completion, last 14 days" data={d.series14.map((p) => ({ label: formatDateKey(p.date, { day: "numeric" }), pct: p.pct }))} />
              </div>
              <div>
                <p className="eyebrow mb-2">By program week</p>
                <CompletionBars ariaLabel="Weekly completion by program week" data={d.weeklySeries.map((w) => ({ label: w.label, pct: w.pct }))} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Commitments</CardTitle>
              <div className="flex gap-2">
                <Button asChild size="sm" variant="primary"><Link href={`/mentor/clients/${s.id}/routine`}><CalendarRange /> Routine</Link></Button>
                <Button asChild size="sm" variant="secondary"><Link href={`/mentor/clients/${s.id}/commitments`}><ListChecks /> Manage</Link></Button>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {commitmentDays.map(({ day, items }) => (
                <div key={day}>
                  <p className="eyebrow mb-2">{day === s.today ? "Today" : "Yesterday"}</p>
                  <ul className="space-y-1.5">
                    {items.map(({ habit, completion, isRestDay }) => {
                      const st = isRestDay ? "rest" : completion?.status ?? (day === s.today ? "open" : "missed");
                      return (
                        <li key={habit.id} className="flex items-center justify-between gap-2 rounded-lg bg-surface px-3 py-2 text-sm">
                          <span className="min-w-0 truncate"><span className="mr-2 text-[0.6rem] uppercase tracking-[0.14em] text-subtle">{PILLAR_LABELS[habit.pillar]}</span>{habit.title}</span>
                          <Badge tone={st === "completed" ? "success" : st === "missed" ? "warning" : "neutral"}>
                            {st === "completed" ? (completion?.valueNumeric ? `${completion.valueNumeric} ${habit.targetUnit ?? ""}` : "Done") : st === "rest" ? "Rest day" : st === "open" ? "Open" : st === "excused" ? "Excused" : "Not logged"}
                          </Badge>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Evening check-ins</CardTitle><span className="text-xs text-muted">Last 5</span></CardHeader>
            <CardContent>{recentCheckins.length ? <CheckinList clientId={s.id} checkins={recentCheckins} /> : <EmptyState icon={ClipboardList} title="No check-ins yet" />}</CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div><CardTitle>Personal development self-assessment</CardTitle><CardDescription>Non-clinical coaching self-assessment, rated 1–10 by the client. Baseline · week 4 · week 8.</CardDescription></div>
            </CardHeader>
            <CardContent className="space-y-5">
              <AssessmentCompare assessments={data.assessments} emptyText="Baseline not completed yet." />
              {data.assessments.length > 0 && (
                <ul className="space-y-2 border-t border-line pt-4" aria-label="Assessment schedule">
                  {[...data.assessments].sort((a, b) => a.dueDate.localeCompare(b.dueDate)).map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-3 text-sm">
                      <span>{ASSESSMENT_KINDS[a.kind].label}<span className="ml-2 text-xs text-muted">due {formatDateKey(a.dueDate)}</span></span>
                      {a.completedAt ? (
                        <span className="text-xs text-success">Submitted {formatDateKey(toDateKey(a.completedAt, s.timezone))}</span>
                      ) : (
                        <Button asChild size="sm" variant={a.dueDate < s.today ? "primary" : "ghost"}><Link href={`/mentor/clients/${s.id}/assessment/${a.id}`}>Complete with {firstName}</Link></Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {s.overdueAssessment && <p className="text-xs text-warning">{ASSESSMENT_KINDS[s.overdueAssessment.kind].label} due {formatDateKey(s.overdueAssessment.dueDate)}: {s.overdueAssessment.daysOverdue} days overdue. Consider completing it together on your next call.</p>}
            </CardContent>
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader><CardTitle>Next session</CardTitle></CardHeader>
            <CardContent>
              {s.nextSession ? (
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm">{formatDayLabel(s.nextSession.startsAt, tz, now)} · {formatTime(s.nextSession.startsAt, tz)}</p>
                    <p className="text-xs text-muted">45-minute mentorship call · Week {s.position?.week}</p>
                  </div>
                  {s.nextSession.meetingUrl && <Button asChild size="sm" variant="primary"><a href={s.nextSession.meetingUrl} target="_blank" rel="noopener noreferrer"><Video /> Join</a></Button>}
                </div>
              ) : <EmptyState icon={CalendarClock} title="No session scheduled" />}
            </CardContent>
          </Card>

          <IntakeCard onboarding={data.onboarding} consents={data.consents ?? []} timezone={tz} />

          <WorkoutPlanCard clientId={clientId} view={workouts} gaps={routineWorkoutGaps(workouts.plan, data.habits, data.restDays, workouts.today)} />

          <Card data-testid="nutrition-card">
            <CardHeader>
              <CardTitle>Nutrition</CardTitle>
              <Button asChild size="sm" variant={nutrition.plan ? "secondary" : "primary"}><Link href={`/mentor/clients/${s.id}/nutrition`}><Salad /> {nutrition.plan ? "Edit plan" : "Build plan"}</Link></Button>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {nutrition.plan ? (
                <>
                  <p>{nutrition.plan.name} · <span className="tabular">{nutrition.plan.calories.toLocaleString()} kcal</span></p>
                  <p className="tabular text-xs text-muted">P {nutrition.plan.targets.protein} g · C {nutrition.plan.targets.carbs} g · F {nutrition.plan.targets.fat} g · {nutrition.plan.waterGlasses} glasses water</p>
                  {mealSchedule(nutrition.plan).filter((m) => m.moved).length > 0 && (
                    <p className="text-xs text-gold" data-testid="meals-moved">Moved by {firstName}: {mealSchedule(nutrition.plan).filter((m) => m.moved).map((m) => `${m.name} to ${formatHhmm(m.time)}`).join(", ")}</p>
                  )}
                  <p className="tabular text-xs text-muted" data-testid="meals-followed">Meals checked off: {nutrition.meals.today} of {nutrition.plan.meals.length} today{nutrition.meals.pct !== null ? ` · ${nutrition.meals.pct}% this week` : ""}</p>
                  <p className="tabular text-xs text-muted">Last 7 days: {nutrition.week.logged}/7 check-ins{nutrition.week.avgRating !== null ? ` · ${nutrition.week.avgRating}/5 on plan · protein ${nutrition.week.proteinDays} days` : ""}</p>
                </>
              ) : <p className="text-muted">No nutrition plan yet. Type a calorie target and pick a template.</p>}
              {!data.clientProfile.nutritionFeaturesEnabled && <p className="text-xs text-warning">{firstName} has nutrition turned off.</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Body &amp; progress photos</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <BodyStatsRow body={body} />
              <BeforeCurrent body={body} emptyText="No shared photos yet. Clients add before and current photos from their Progress tab and choose what to share with you." />
              <p className="text-xs text-muted">Self-reported by the client, for coaching only. You see only photos they choose to share.</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Goals</CardTitle>
              <Button asChild size="sm" variant="secondary"><Link href={`/mentor/clients/${s.id}/goals`}><Target /> Manage</Link></Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {data.goals.length === 0 && <EmptyState icon={Target} title="No goals yet" />}
              {data.goals.map((g) => (
                <div key={g.id}>
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm">{g.title}</p>
                    <span className="text-[0.6rem] uppercase tracking-[0.14em] text-gold">{PILLAR_LABELS[g.pillar]}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-3"><ProgressBar value={g.progressPct} label={`${g.title} progress`} /><span className="tabular text-xs text-muted">{g.progressPct}%</span></div>
                  <p className="mt-1.5 text-[0.7rem] text-subtle">{g.milestones.filter((m) => m.completedAt).length}/{g.milestones.length} milestones</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Session notes</CardTitle></CardHeader>
            <CardContent><NotesPanel clientId={s.id} notes={data.notes} timezone={tz} /></CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Messages</CardTitle><MarkReadButton clientId={s.id} count={s.unreadMessages} /></CardHeader>
            <CardContent>
              {messages.length === 0 ? <EmptyState icon={MessageSquare} title="No messages yet" /> : (
                <ul className="space-y-2">
                  {messages.map((m) => {
                    const mine = m.senderId !== s.id;
                    return (
                      <li key={m.id} className={`rounded-xl px-3 py-2 text-sm ${mine ? "ml-8 bg-elevated" : "mr-8 border border-line bg-surface"}`}>
                        <p>{m.body}</p>
                        <p className="mt-1 text-[0.65rem] text-subtle">{mine ? "You" : firstName} · {formatDayLabel(m.createdAt, tz, now)} {formatTime(m.createdAt, tz)}{!mine && !m.readAt && <span className="ml-1 text-gold">· unread</span>}</p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Recent training</CardTitle></CardHeader>
            <CardContent>
              {data.workouts.length === 0 ? <EmptyState icon={Dumbbell} title="No workouts logged" /> : (
                <ul className="divide-y divide-line text-sm">
                  {[...data.workouts].sort((a, b) => b.performedOn.localeCompare(a.performedOn)).slice(0, 5).map((w) => (
                    <li key={w.id} className="flex justify-between py-2"><span>{w.title}</span><span className="text-xs text-muted">{formatDateKey(w.performedOn)} · {w.durationMinutes} min · RPE {w.perceivedEffort}</span></li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {data.payments && (
            <Card>
              <CardHeader><div><CardTitle>Payments</CardTitle><CardDescription>Administrator only</CardDescription></div></CardHeader>
              <CardContent>
                <ul className="divide-y divide-line text-sm">
                  {[...data.payments].sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? "")).map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                      <span className="min-w-0 truncate text-xs">{p.description}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="tabular text-xs">{formatCurrency(p.amountCents)}</span>
                        <Badge tone={p.status === "succeeded" ? "success" : p.status === "failed" ? "danger" : "neutral"}>{p.status === "succeeded" ? "Paid" : p.status === "scheduled" ? `Due ${p.dueDate ? formatDateKey(p.dueDate) : ""}` : p.status}</Badge>
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
      {d.viewer.isAdmin && <RemoveClient clientId={s.id} name={s.name} />}
    </div>
  );
}
