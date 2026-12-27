import "server-only";
import { notFound } from "next/navigation";
import { requireStaff, type Viewer } from "../auth/viewer";
import { getNow } from "../config/env";
import { dailySeries, indexCompletions, itemsForDay, pct, tallyDay, tallyRange } from "../domain/accountability";
import {
  addDays,
  formatLongDate,
  greetingFor,
  hhmmToMinutes,
  minutesOfDay,
  toDateKey,
  weekdayOf,
  type DateKey,
} from "../domain/dates";
import { isOnboarding, onboardingProgress, ONBOARDING_STEPS, type OnboardingStepKey } from "../domain/onboarding";
import { buildPriorityQueue, type PriorityItem } from "../domain/priorities";
import { summarizeClient, type ClientSummary } from "../domain/summary";
import type { Appointment, ClientDataSet, MentorSettings, MentorTask, Payment } from "../domain/types";
import { getRepository } from "../repo";
import { assertCanCoachClient, AccessDeniedError, coachableClientIds } from "./access";

export type ReviewMode = "morning" | "afternoon" | "weekly";

export interface FinancialSnapshot {
  mentorshipCollectedMtdCents: number;
  discoveryCollectedMtdCents: number;
  contractedOutstandingCents: number;
  failedPaymentsCents: number;
  /** Recurring subscriptions (Brotherhood membership) — feature-flagged, 0 until launch. */
  mrrCents: number;
}

export interface MentorDashboard {
  viewer: Viewer;
  now: string;
  today: DateKey;
  timezone: string;
  greeting: string;
  dateLabel: string;
  settings: MentorSettings;
  isUnavailableToday: boolean;
  isWorkingDay: boolean;
  suggestedMode: ReviewMode;
  clients: ClientSummary[];
  priorities: PriorityItem[];
  hiddenCount: { completed: number; snoozed: number };
  stats: {
    activeClients: number;
    needsAttention: number;
    upcomingSessions7d: number;
    unreadMessages: number;
    weeklyAccountabilityPct: number | null;
  };
  finance: FinancialSnapshot | null;
  schedule: (Appointment & { clientName: string })[];
  tasks: MentorTask[];
  morning: {
    yesterday: DateKey;
    commitments: { clientId: string; name: string; completed: number; counted: number; pct: number | null; checkedIn: boolean }[];
  };
  afternoon: {
    tomorrow: DateKey;
    tomorrowSessions: (Appointment & { clientName: string })[];
    tomorrowCommitments: { clientId: string; name: string; scheduled: number }[];
  };
  weekly: { clientId: string; name: string; week: number | null; completion7d: number | null; professionalGoalPct: number | null; nextSession: string | null }[];
  /** Paid clients who haven't finished onboarding — kept out of the active-client stats. */
  onboarding: OnboardingRow[];
}

export interface OnboardingRow {
  clientId: string;
  name: string;
  done: number;
  total: number;
  nextStep: string | null;
  startedAt: string;
  programStart: DateKey | null;
}

function onboardingRow(d: ClientDataSet): OnboardingRow {
  const o = d.onboarding!;
  const p = onboardingProgress(o);
  return {
    clientId: d.profile.id,
    name: d.profile.fullName,
    done: p.done,
    total: p.total,
    nextStep: p.next ? (ONBOARDING_STEPS.find((s) => s.key === (p.next as OnboardingStepKey))?.title ?? null) : null,
    startedAt: o.createdAt,
    programStart: d.enrollment?.startDate ?? null,
  };
}

function financeFor(datasets: ClientDataSet[], today: DateKey, tz: string): FinancialSnapshot {
  const payments: Payment[] = datasets.flatMap((d) => d.payments ?? []);
  const monthPrefix = today.slice(0, 7);
  const paidThisMonth = (p: Payment) => p.status === "succeeded" && p.paidAt && toDateKey(p.paidAt, tz).startsWith(monthPrefix);
  const sum = (ps: Payment[]) => ps.reduce((s, p) => s + p.amountCents, 0);
  return {
    mentorshipCollectedMtdCents: sum(payments.filter((p) => p.productKind === "mentorship" && paidThisMonth(p))),
    discoveryCollectedMtdCents: sum(payments.filter((p) => p.productKind === "discovery_session" && paidThisMonth(p))),
    contractedOutstandingCents: sum(payments.filter((p) => ["scheduled", "pending", "failed"].includes(p.status))),
    failedPaymentsCents: sum(payments.filter((p) => p.status === "failed")),
    mrrCents: 0,
  };
}

export async function getMentorDashboard(): Promise<MentorDashboard> {
  const viewer = await requireStaff();
  const repo = await getRepository();
  const now = getNow();
  const settings = await repo.getMentorSettings(viewer.id);
  const tz = settings.timezone;
  const today = toDateKey(now, tz);
  const ids = await coachableClientIds(viewer, repo);
  const [datasets, tasks, actions] = await Promise.all([
    repo.loadClients(ids, { includePrivateNotes: true, includePayments: viewer.isAdmin }),
    repo.listMentorTasks(viewer.id),
    repo.listPriorityActions(viewer.id),
  ]);
  const active = datasets.filter((d) => d.clientProfile.status !== "graduated" && !isOnboarding(d.onboarding));
  const summaries = active.map((d) => summarizeClient(d, now)).sort((a, b) => a.name.localeCompare(b.name));
  const queue = buildPriorityQueue({ clients: summaries, actions, tasks, now, mentorTimezone: tz, includePayments: viewer.isAdmin });

  const weekday = weekdayOf(today);
  const minutes = minutesOfDay(now, tz);
  const suggestedMode: ReviewMode =
    weekday === settings.weeklyPrepDay
      ? "weekly"
      : minutes >= hhmmToMinutes(settings.afternoonReviewTime) - 120
        ? "afternoon"
        : "morning";

  const nameOf = new Map(datasets.map((d) => [d.profile.id, d.profile.fullName]));
  const in7d = now.getTime() + 7 * 86_400_000;
  const schedule = datasets
    .flatMap((d) => d.appointments)
    .filter((a) => a.status === "scheduled" && new Date(a.endsAt) > now && new Date(a.startsAt).getTime() < in7d)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .map((a) => ({ ...a, clientName: nameOf.get(a.clientId ?? "") ?? "Client" }));

  // Weekly accountability across active clients (trailing 7 days, each in the client's own zone).
  const totals = active.reduce(
    (acc, d) => {
      const ct = toDateKey(now, d.profile.timezone);
      const t = tallyRange({ habits: d.habits, completions: d.completions, restDays: d.restDays, from: addDays(ct, -6), to: ct, today: ct });
      return { completed: acc.completed + t.completed, counted: acc.counted + t.counted };
    },
    { completed: 0, counted: 0 },
  );

  const yesterday = addDays(today, -1);
  const tomorrow = addDays(today, 1);
  const attentionIds = new Set(queue.items.filter((i) => i.level !== "low").map((i) => i.clientId));
  for (const s of summaries) if (s.status === "priority_follow_up" || s.status === "needs_check_in") attentionIds.add(s.id);

  return {
    viewer,
    now: now.toISOString(),
    today,
    timezone: tz,
    greeting: greetingFor(now, tz),
    dateLabel: formatLongDate(now, tz),
    settings,
    isUnavailableToday: settings.unavailableDays.includes(weekday),
    isWorkingDay: settings.workingDays.includes(weekday),
    suggestedMode,
    clients: summaries,
    priorities: queue.items,
    hiddenCount: queue.hiddenCount,
    stats: {
      activeClients: summaries.filter((s) => s.status !== "paused").length,
      needsAttention: attentionIds.size,
      upcomingSessions7d: schedule.length,
      unreadMessages: summaries.reduce((s, c) => s + c.unreadMessages, 0),
      weeklyAccountabilityPct: totals.counted ? Math.round((totals.completed / totals.counted) * 100) : null,
    },
    finance: viewer.isAdmin ? financeFor(datasets, today, tz) : null,
    schedule,
    tasks: tasks.filter((t) => !t.completedAt).sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999")),
    morning: {
      yesterday,
      commitments: active.map((d) => {
        const y = addDays(toDateKey(now, d.profile.timezone), -1);
        const t = tallyDay(itemsForDay(d.habits, indexCompletions(d.completions), d.restDays, y), false);
        return { clientId: d.profile.id, name: d.profile.fullName, completed: t.completed, counted: t.counted, pct: pct(t), checkedIn: d.checkins.some((c) => c.date === y) };
      }),
    },
    afternoon: {
      tomorrow,
      tomorrowSessions: schedule.filter((a) => toDateKey(a.startsAt, tz) === tomorrow),
      tomorrowCommitments: active.map((d) => ({
        clientId: d.profile.id,
        name: d.profile.fullName,
        scheduled: itemsForDay(d.habits, new Map(), d.restDays, addDays(toDateKey(now, d.profile.timezone), 1)).length,
      })),
    },
    weekly: summaries.map((s) => ({
      clientId: s.id,
      name: s.name,
      week: s.position?.week ?? null,
      completion7d: s.completion7d,
      professionalGoalPct: s.professionalGoalPct,
      nextSession: s.nextSession?.startsAt ?? null,
    })),
    onboarding: datasets.filter((d) => isOnboarding(d.onboarding)).map(onboardingRow),
  };
}

export interface ClientDetail {
  viewer: Viewer;
  now: string;
  mentorTimezone: string;
  data: ClientDataSet;
  summary: ClientSummary;
  priorities: PriorityItem[];
  tasks: MentorTask[];
  series14: ReturnType<typeof dailySeries>;
  weeklySeries: { week: number; label: string; pct: number | null }[];
}

export async function getClientDetail(clientId: string): Promise<ClientDetail> {
  const viewer = await requireStaff();
  const repo = await getRepository();
  try {
    await assertCanCoachClient(viewer, clientId, repo);
  } catch (e) {
    if (e instanceof AccessDeniedError) notFound();
    throw e;
  }
  const now = getNow();
  const [settings, [data], tasks, actions] = await Promise.all([
    repo.getMentorSettings(viewer.id),
    repo.loadClients([clientId], { includePrivateNotes: true, includePayments: viewer.isAdmin }),
    repo.listMentorTasks(viewer.id),
    repo.listPriorityActions(viewer.id),
  ]);
  if (!data) notFound();
  const summary = summarizeClient(data, now);
  const clientTasks = tasks.filter((t) => t.clientId === clientId);
  const queue = buildPriorityQueue({ clients: [summary], actions, tasks: clientTasks, now, mentorTimezone: settings.timezone, includePayments: viewer.isAdmin });
  const today = summary.today;
  const base = { habits: data.habits, completions: data.completions, restDays: data.restDays, today };

  const weeklySeries: ClientDetail["weeklySeries"] = [];
  if (data.enrollment) {
    for (let w = 1; w <= data.enrollment.durationWeeks; w++) {
      const from = addDays(data.enrollment.startDate, (w - 1) * 7);
      const to = addDays(from, 6);
      weeklySeries.push({ week: w, label: `W${w}`, pct: from > today ? null : pct(tallyRange({ ...base, from, to })) });
    }
  }
  return {
    viewer,
    now: now.toISOString(),
    mentorTimezone: settings.timezone,
    data,
    summary,
    priorities: queue.items,
    tasks: clientTasks.filter((t) => !t.completedAt),
    series14: dailySeries({ ...base, from: addDays(today, -13), to: today }),
    weeklySeries,
  };
}

export async function getClientsOverview() {
  const d = await getMentorDashboard();
  return { clients: d.clients, now: d.now, timezone: d.timezone, priorities: d.priorities, onboarding: d.onboarding };
}

