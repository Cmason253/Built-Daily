import { BookOpen, CalendarClock, ClipboardCheck, MessageSquare, Target, Video } from "lucide-react";
import { itemProgress } from "@/components/program/week-view";
import type { Metadata } from "next";
import Link from "next/link";
import { CommitmentItem } from "@/components/client/commitment-item";
import { EveningCheckin } from "@/components/client/evening-checkin";
import { ProgressBar } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { TimelineMeal } from "@/components/nutrition/timeline-meal";
import { AddTodoButton, TimelineTodo } from "@/components/client/todos";
import { AiAgreementCard } from "@/components/client/ai-agreement-card";
import { loadClientTodos } from "@/lib/dal/todos";
import { todosForDay } from "@/lib/domain/todos";
import { getClientHome } from "@/lib/dal/client";
import { loadClientNutrition } from "@/lib/dal/nutrition";
import { mealSchedule } from "@/lib/domain/nutrition";
import { loadClientWorkouts, todaysWorkoutLink } from "@/lib/dal/workouts";
import { ASSESSMENT_KINDS, currentAssessment } from "@/lib/domain/assessments";
import { formatDateKey, formatDayLabel, formatTime } from "@/lib/domain/dates";
import { formatHhmm, nextUpWithMeals, withExtras } from "@/lib/domain/routine";
import { PILLAR_LABELS } from "@/lib/domain/types";

export const metadata: Metadata = { title: "Today" };

const PILLAR_LINE: Record<string, string> = { mind: "Discipline & reflection", body: "Strength & recovery", purpose: "Work, family & direction", faith: "Optional faith practice" };

export default async function ClientHomePage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const view = (await searchParams).view === "pillars" ? "pillars" : "timeline";
  const h = await getClientHome();
  const [wv, nv, tv] = await Promise.all([
    loadClientWorkouts(h.viewer, h.viewer.id),
    h.data.clientProfile.nutritionFeaturesEnabled ? loadClientNutrition(h.viewer, h.viewer.id) : null,
    loadClientTodos(h.viewer, h.viewer.id),
  ]);
  const workoutLink = todaysWorkoutLink(wv, "/client/training#todays-workout");
  // Meals from the nutrition plan sit on the timeline; they aren't commitments and don't count toward execution.
  const meals = nv?.plan ? mealSchedule(nv.plan) : [];
  // The client's own to-dos sit on the timeline too (timed ones in place, the rest under Anytime); never counted.
  const todos = todosForDay(tv.todos, tv.checks, h.today);
  const extras = [
    ...meals.map((m) => ({ type: "meal" as const, time: m.time, meal: m })),
    ...todos.filter((t) => t.todo.scheduledTime).map((t) => ({ type: "todo" as const, time: t.todo.scheduledTime!, ...t })),
  ];
  const untimed = todos.filter((t) => !t.todo.scheduledTime);
  const baseSections = untimed.length && !h.timeline.some((sec) => sec.key === "anytime")
    ? [...h.timeline, { key: "anytime" as const, label: "Anytime today", line: "No set time — fit these in", items: [] }]
    : h.timeline;
  const timeline = withExtras(baseSections, extras).map((sec) => sec.key === "anytime"
    ? { ...sec, rows: [...sec.rows, ...untimed.map((t) => ({ kind: "extra" as const, extra: { type: "todo" as const, time: "", ...t } }))] }
    : sec);
  const eatenToday = new Set(nv?.mealsToday ?? []);
  const next = nextUpWithMeals(h.timeline.flatMap((s) => s.items), meals, eatenToday, h.nowMinutes);
  const nextId = next?.kind === "item" ? next.id : null;
  const s = h.summary;
  const now = new Date(h.now);
  const tz = h.data.profile.timezone;
  const latestFromMentor = [...h.data.messages].filter((m) => m.senderId !== h.viewer.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const latestNote = [...h.data.notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const assessment = currentAssessment(h.data.assessments, h.today);
  const thisWeek = s.position?.started && !s.position.finished ? h.data.programWeeks.find((w) => w.weekNumber === s.position!.week) : undefined;
  const weekProgress = thisWeek ? itemProgress(thisWeek, h.data.weekItemCompletions ?? []) : null;
  const todayPct = s.todayScheduled ? Math.round((s.todayCompleted / s.todayScheduled) * 100) : 0;
  const primaryGoals = h.data.goals.filter((g) => g.status === "active").slice(0, 3);

  return (
    <div className="space-y-6 animate-fade-up">
      <section>
        <p className="eyebrow">{formatDateKey(h.today, { weekday: "long", month: "long", day: "numeric" })}{s.position ? ` · Week ${s.position.week} of ${s.position.totalWeeks}` : ""}</p>
        <h1 className="display mt-2 text-[1.75rem] leading-tight">{h.greeting}, {s.firstName}.</h1>
        <p className="mt-1 font-serif text-lg italic text-gold/90">Own your day. Better is built daily.</p>
      </section>

      {!h.data.clientProfile.aiProcessingEnabled && <AiAgreementCard />}

      <section className="rounded-2xl border border-line bg-card p-5" aria-labelledby="exec-title">
        <div className="flex items-baseline justify-between">
          <h2 id="exec-title" className="eyebrow !text-gold">Daily execution</h2>
          <p className="display tabular text-2xl text-gold" data-testid="daily-execution">{todayPct}%</p>
        </div>
        <ProgressBar value={todayPct} className="mt-3" label={`Today: ${todayPct}% of commitments complete`} />
        <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-muted">
          <span>{s.todayCompleted} of {s.todayScheduled} commitments completed</span>
          <span>Last 7 days: {h.weekPct ?? 0}%{s.position ? ` · ${s.position.daysRemaining} days left` : ""}</span>
        </div>
      </section>

      <section aria-labelledby="today-title" className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <h2 id="today-title" className="display whitespace-nowrap">Today&apos;s plan</h2>
          <div className="flex items-center gap-2">
          <AddTodoButton today={h.today} />
          <nav aria-label="View" className="flex rounded-lg border border-line bg-surface p-0.5 text-xs">
            {(["timeline", "pillars"] as const).map((v) => (
              <Link key={v} href={v === "timeline" ? "/client" : "/client?view=pillars"} scroll={false} aria-current={view === v ? "page" : undefined}
                className={cn("rounded-md px-3 py-1.5", view === v ? "bg-elevated text-fg" : "text-muted hover:text-fg")}>
                {v === "timeline" ? "Timeline" : "Pillars"}
              </Link>
            ))}
          </nav>
          </div>
        </div>
        {h.timeline.every((t) => t.items.length === 0) && todos.length === 0 && <p className="text-sm text-muted">Nothing scheduled today. Rest is part of the work.</p>}
        {view === "timeline"
          ? timeline.filter((sec) => sec.rows.length > 0).map((sec) => (
            <div key={sec.key} data-testid="timeline-section">
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h3 className="eyebrow !text-gold">{sec.label}</h3>
                <p className="hidden text-right text-[0.7rem] text-subtle sm:block">{sec.line}</p>
              </div>
              <ol className="space-y-2">
                {sec.rows.map((r) => r.kind === "extra" ? (r.extra.type === "todo" ? (
                  <li key={`todo-${r.extra.todo.id}`} className="grid grid-cols-[4.25rem_minmax(0,1fr)] items-start gap-2">
                    <span className="tabular pt-3.5 text-xs text-muted">{r.extra.time ? formatHhmm(r.extra.time) : "Anytime"}</span>
                    <TimelineTodo todo={r.extra.todo} done={r.extra.done} today={h.today} />
                  </li>
                ) : (
                  <li key={`meal-${r.extra.meal.index}`} className="grid grid-cols-[4.25rem_minmax(0,1fr)] items-start gap-2">
                    <span className={cn("tabular pt-3.5 text-xs", next?.kind === "meal" && next.index === r.extra.meal.index ? "text-gold" : "text-muted")}>{formatHhmm(r.extra.time)}</span>
                    <TimelineMeal meal={r.extra.meal} done={eatenToday.has(r.extra.meal.index)} next={next?.kind === "meal" && next.index === r.extra.meal.index} />
                  </li>
                )) : (
                  <li key={r.item.habit.id} className="grid grid-cols-[4.25rem_minmax(0,1fr)] items-start gap-2">
                    <span className={cn("tabular pt-3.5 text-xs", r.item.habit.id === nextId ? "text-gold" : "text-muted")}>{r.item.habit.scheduledTime ? formatHhmm(r.item.habit.scheduledTime) : "Anytime"}</span>
                    <CommitmentItem as="div" item={r.item} date={h.today} next={r.item.habit.id === nextId} workout={workoutLink} />
                  </li>
                ))}
              </ol>
            </div>
          ))
          : h.todayByPillar.map((g) => (
            <div key={g.pillar}>
              <div className="mb-2 flex items-baseline justify-between">
                <h3 className="eyebrow !text-gold">{PILLAR_LABELS[g.pillar]}</h3>
                <p className="text-[0.7rem] text-subtle">{PILLAR_LINE[g.pillar]}</p>
              </div>
              <ul className="space-y-2">
                {g.items.map((i) => <CommitmentItem key={i.habit.id} item={i} date={h.today} next={i.habit.id === nextId} showTime showPillar={false} workout={workoutLink} />)}
                {g.pillar === "body" && meals.map((m) => <li key={`meal-${m.index}`}><TimelineMeal meal={m} done={eatenToday.has(m.index)} showTime /></li>)}
              </ul>
            </div>
          )).concat(todos.length ? [(
            <div key="my-todos">
              <div className="mb-2 flex items-baseline justify-between">
                <h3 className="eyebrow !text-gold">My to-dos</h3>
                <p className="text-[0.7rem] text-subtle">Yours · not counted</p>
              </div>
              <ul className="space-y-2">{todos.map((t) => <li key={t.todo.id}><TimelineTodo todo={t.todo} done={t.done} today={h.today} showTime /></li>)}</ul>
            </div>
          )] : [])}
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
