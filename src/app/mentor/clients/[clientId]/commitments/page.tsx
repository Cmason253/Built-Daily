import { ArrowLeft, CalendarRange, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Metadata } from "next";
import Link from "next/link";
import { AddCommitmentButton, CommitmentRow, DayHeader, EndedCommitment, RestDayPicker, RoutinePreview, type DayCell, type RoutineDay } from "@/components/mentor/commitments";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getClientDetail } from "@/lib/dal/mentor";
import { indexCompletions, isScheduledOn, itemsForDay } from "@/lib/domain/accountability";
import { buildTimeline, byTime } from "@/lib/domain/routine";
import { addDays, dateRange, formatDateKey } from "@/lib/domain/dates";
import { PILLAR_LABELS, type Pillar } from "@/lib/domain/types";

export const metadata: Metadata = { title: "Commitments" };

const PILLARS: Pillar[] = ["mind", "body", "purpose", "faith"];

export default async function CommitmentsPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const { data, summary: s } = await getClientDetail(clientId);
  const today = s.today;
  const idx = indexCompletions(data.completions);
  const restSet = new Set(data.restDays.map((r) => r.date));
  const window = dateRange(addDays(today, -6), today);
  const faithEnabled = data.clientProfile.faithCommitmentsEnabled;

  const live = data.habits.filter((h) => h.isActive && (!h.endDate || h.endDate >= today));
  const ended = data.habits.filter((h) => h.isActive && h.endDate && h.endDate < today).sort((a, b) => (b.endDate ?? "").localeCompare(a.endDate ?? ""));

  const cellsFor = (habit: (typeof live)[number]): DayCell[] =>
    window.map((date) => {
      const scheduled = isScheduledOn(habit, date);
      const c = idx.get(`${habit.id}|${date}`);
      const rest = scheduled && habit.isWorkout && restSet.has(date);
      const status = !scheduled ? null : rest ? "rest" : c ? c.status : date === today ? "open" : "missed";
      const value = c?.valueNumeric != null ? `${c.valueNumeric} ${habit.targetUnit ?? ""}`.trim() : null;
      return { date, scheduled, status, value };
    });

  const routine: RoutineDay[] = dateRange(today, addDays(today, 6)).map((date) => ({
    date,
    label: date === today ? "Today" : formatDateKey(date, { weekday: "short" }),
    sections: buildTimeline(itemsForDay(live.filter((h) => faithEnabled || h.pillar !== "faith"), new Map(), [], date)).map((sec) => ({
      key: sec.key, label: sec.label,
      items: sec.items.map(({ habit: h }) => ({ id: h.id, time: h.scheduledTime ?? null, title: h.title, pillar: h.pillar, reminder: !!h.reminderTime })),
    })),
  }));

  const restDays = dateRange(addDays(today, -3), addDays(today, 10)).map((date) => ({
    date, isRest: restSet.has(date), isToday: date === today, label: formatDateKey(date, { weekday: "long", month: "short", day: "numeric" }),
  }));

  return (
    <div className="space-y-6 animate-fade-up">
      <Link href={`/mentor/clients/${clientId}`} className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg"><ArrowLeft className="size-3.5" /> {s.name}</Link>
      <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="eyebrow">Commitment builder</p>
          <h1 className="display mt-1 text-2xl">{s.firstName}&apos;s commitments</h1>
          <p className="mt-1 text-sm text-muted">Only scheduled days count. Excused, rescheduled and rest days never count against {s.firstName}.</p>
        </div>
        <div className="flex gap-2">
          <Button asChild size="sm" variant="primary"><Link href={`/mentor/clients/${clientId}/routine`}><CalendarRange className="size-4" /> Routine builder</Link></Button>
          <AddCommitmentButton clientId={clientId} today={today} faithEnabled={faithEnabled} />
        </div>
      </header>

      {live.length === 0 && (
        <Card><CardContent className="pt-6"><EmptyState icon={ListChecks} title="No active commitments" description="Add the first commitment to start daily accountability." /></CardContent></Card>
      )}

      {live.length > 0 && (
        <Card>
          <CardHeader><div><CardTitle>Daily routine</CardTitle><CardDescription>{s.firstName}&apos;s Timeline for each day of the coming week. Set times and sections when you add or edit a commitment.</CardDescription></div></CardHeader>
          <CardContent><RoutinePreview days={routine} /></CardContent>
        </Card>
      )}

      {PILLARS.map((pillar) => {
        const habits = live.filter((h) => h.pillar === pillar).sort(byTime);
        if (!habits.length) return null;
        return (
          <Card key={pillar}>
            <CardHeader>
              <CardTitle>{PILLAR_LABELS[pillar]}</CardTitle>
              <span className="text-xs text-muted">Last 7 days · tap an open day to excuse or reschedule</span>
            </CardHeader>
            <CardContent>
              <DayHeader days={window} />
              <ul className="divide-y divide-line">
                {habits.map((h) => <CommitmentRow key={h.id} clientId={clientId} habit={h} cells={cellsFor(h)} today={today} faithEnabled={faithEnabled} />)}
              </ul>
            </CardContent>
          </Card>
        );
      })}

      <Card>
        <CardHeader><div><CardTitle>Rest days</CardTitle><CardDescription>Workout commitments are skipped on rest days. Tap a day to toggle.</CardDescription></div></CardHeader>
        <CardContent><RestDayPicker clientId={clientId} days={restDays} /></CardContent>
      </Card>

      {ended.length > 0 && (
        <Card>
          <CardHeader><div><CardTitle>Ended</CardTitle><CardDescription>History is kept. Restarting resumes from today without counting the gap.</CardDescription></div></CardHeader>
          <CardContent><ul className="divide-y divide-line">{ended.map((h) => <EndedCommitment key={h.id} clientId={clientId} habit={h} />)}</ul></CardContent>
        </Card>
      )}
    </div>
  );
}
