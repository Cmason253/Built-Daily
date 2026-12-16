import { pct, tallyRange, trailingWindow, itemsForDay, indexCompletions, tallyDay } from "./accountability";
import { addDays, diffDays, toDateKey, type DateKey } from "./dates";
import { programPosition, weekTitle, type ProgramPosition } from "./program";
import type { Appointment, Assessment, ClientDataSet, DailyCheckin, Habit, Payment } from "./types";

export interface ClientSummary {
  id: string;
  name: string;
  firstName: string;
  initials: string;
  avatarUrl: string | null;
  timezone: string;
  status: ClientDataSet["clientProfile"]["status"];
  occupation: string | null;
  primaryGoals: string[];
  today: DateKey;
  position: ProgramPosition | null;
  weekTitle: string | null;
  /** Trailing 7 days, null when nothing was scheduled. */
  completion7d: number | null;
  /** Scheduled commitments missed in the trailing 7 days (excused, rest and today never count). */
  missed7d: number;
  mind7d: number | null;
  body7d: number | null;
  purpose7d: number | null;
  /** Professional goal completion: average progress of active purpose goals. */
  professionalGoalPct: number | null;
  todayCompleted: number;
  todayScheduled: number;
  lastCheckin: DailyCheckin | null;
  /** Consecutive days (ending yesterday) without an evening check-in. */
  missedCheckinDays: number;
  openSupportRequest: DailyCheckin | null;
  nextSession: Appointment | null;
  unreadMessages: number;
  oldestUnreadAt: string | null;
  oldestUnreadId: string | null;
  overdueAssessment: (Assessment & { daysOverdue: number }) | null;
  missedWorkoutYesterday: Habit | null;
  outstandingPayment: Payment | null;
}

export function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

const MAX_CHECKIN_LOOKBACK = 14;

export function summarizeClient(data: ClientDataSet, now: Date): ClientSummary {
  const tz = data.profile.timezone;
  const today = toDateKey(now, tz);
  const yesterday = addDays(today, -1);
  const { from, to } = trailingWindow(today, 7);
  const base = { habits: data.habits, completions: data.completions, restDays: data.restDays, from, to, today };

  const position = data.enrollment ? programPosition(data.enrollment, today) : null;
  const enrollmentStart = data.enrollment?.startDate ?? null;

  const weekTally = tallyRange(base);

  // Today
  const idx = indexCompletions(data.completions);
  const todayItems = itemsForDay(data.habits, idx, data.restDays, today).filter(
    (i) => !i.isRestDay && i.completion?.status !== "excused" && i.completion?.status !== "rescheduled",
  );
  const todayTally = tallyDay(todayItems, true);

  // Check-ins
  const checkinsByDate = new Map(data.checkins.map((c) => [c.date, c]));
  const sortedCheckins = [...data.checkins].sort((a, b) => (a.date < b.date ? 1 : -1));
  let missed = 0;
  for (let i = 1; i <= MAX_CHECKIN_LOOKBACK; i++) {
    const d = addDays(today, -i);
    if (enrollmentStart && d < enrollmentStart) break;
    if (checkinsByDate.has(d)) break;
    missed++;
  }
  const openSupportRequest =
    sortedCheckins.find(
      (c) => c.mentorCheckinRequested && !c.mentorAcknowledgedAt && diffDays(c.date, today) <= 3,
    ) ?? null;

  // Sessions
  const nextSession =
    data.appointments
      .filter((a) => a.status === "scheduled" && new Date(a.endsAt) > now)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0] ?? null;

  // Messages from the client that the mentor has not read
  const unread = data.messages
    .filter((m) => m.senderId === data.profile.id && !m.readAt)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  // Assessments
  const overdue = data.assessments
    .filter((a) => !a.completedAt && a.dueDate < today)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];

  // Workouts scheduled yesterday and not done (rest days and excused items don't count)
  const yItems = itemsForDay(data.habits.filter((h) => h.isWorkout), idx, data.restDays, yesterday);
  const missedWorkout =
    enrollmentStart && yesterday >= enrollmentStart
      ? yItems.find((i) => !i.isRestDay && (!i.completion || i.completion.status === "missed"))?.habit ?? null
      : null;

  const outstandingPayment =
    data.payments
      ?.filter(
        (p) =>
          p.status === "failed" ||
          ((p.status === "pending" || p.status === "scheduled") && p.dueDate !== null && p.dueDate < today),
      )
      .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""))[0] ?? null;

  const purposeGoals = data.goals.filter((g) => g.pillar === "purpose" && g.status === "active");
  const professionalGoalPct = purposeGoals.length
    ? Math.round(purposeGoals.reduce((s, g) => s + g.progressPct, 0) / purposeGoals.length)
    : null;

  const name = data.profile.fullName;
  return {
    id: data.profile.id,
    name,
    firstName: data.profile.preferredName ?? name.split(" ")[0]!,
    initials: initialsOf(name),
    avatarUrl: data.profile.avatarUrl,
    timezone: tz,
    status: data.clientProfile.status,
    occupation: data.clientProfile.occupation,
    primaryGoals: data.clientProfile.primaryGoals,
    today,
    position,
    weekTitle: position ? weekTitle(data.programWeeks, position.week) : null,
    completion7d: pct(weekTally),
    missed7d: weekTally.missed,
    mind7d: pct(tallyRange({ ...base, pillar: "mind" })),
    body7d: pct(tallyRange({ ...base, pillar: "body" })),
    purpose7d: pct(tallyRange({ ...base, pillar: "purpose" })),
    professionalGoalPct,
    todayCompleted: todayTally.completed,
    todayScheduled: todayItems.length,
    lastCheckin: sortedCheckins[0] ?? null,
    missedCheckinDays: missed,
    openSupportRequest,
    nextSession,
    unreadMessages: unread.length,
    oldestUnreadAt: unread[0]?.createdAt ?? null,
    oldestUnreadId: unread[0]?.id ?? null,
    overdueAssessment: overdue ? { ...overdue, daysOverdue: diffDays(overdue.dueDate, today) } : null,
    missedWorkoutYesterday: missedWorkout,
    outstandingPayment,
  };
}
