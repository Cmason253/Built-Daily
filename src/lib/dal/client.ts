import "server-only";
import { requireClient, type Viewer } from "../auth/viewer";
import { getNow } from "../config/env";
import { indexCompletions, itemsForDay, pct, tallyRange, type DayItem } from "../domain/accountability";
import { addDays, greetingFor, minutesOfDay, type DateKey } from "../domain/dates";
import { buildTimeline, nextUp, type TimelineSection } from "../domain/routine";
import { summarizeClient, type ClientSummary } from "../domain/summary";
import type { ClientDataSet, DailyCheckin, Pillar, Profile } from "../domain/types";
import { getRepository } from "../repo";

export interface ClientHome {
  viewer: Viewer;
  now: string;
  greeting: string;
  data: ClientDataSet;
  summary: ClientSummary;
  mentor: Pick<Profile, "id" | "fullName" | "preferredName" | "avatarUrl"> | null;
  today: DateKey;
  todayByPillar: { pillar: Pillar; items: DayItem[] }[];
  /** Today's commitments in the order of the day (Morning → Evening, then Anytime). */
  timeline: TimelineSection[];
  /** The next open commitment, by the client's local time. */
  nextUpId: string | null;
  /** The client's local minutes past midnight, for picking "up next" across commitments and meals. */
  nowMinutes: number;
  /** Trailing 7 days (a calendar week would read 100% on Monday morning). */
  weekPct: number | null;
  todayCheckin: DailyCheckin | null;
  weeklySeries: { week: number; label: string; pct: number | null }[];
}

const PILLAR_ORDER: Pillar[] = ["faith", "mind", "body", "purpose"];

/** The signed-in client's own data. A client can only ever load their own id. */
export async function getClientHome(): Promise<ClientHome> {
  const viewer = await requireClient();
  const repo = await getRepository();
  const now = getNow();
  const [data] = await repo.loadClients([viewer.id], { includePrivateNotes: false, includePayments: true });
  if (!data) throw new Error("Client record not found");
  const summary = summarizeClient(data, now);
  const today = summary.today;
  const habits = data.clientProfile.faithCommitmentsEnabled ? data.habits : data.habits.filter((h) => h.pillar !== "faith");
  const items = itemsForDay(habits, indexCompletions(data.completions), data.restDays, today);
  const base = { habits, completions: data.completions, restDays: data.restDays, today };

  const weeklySeries: ClientHome["weeklySeries"] = [];
  if (data.enrollment) {
    for (let w = 1; w <= data.enrollment.durationWeeks; w++) {
      const from = addDays(data.enrollment.startDate, (w - 1) * 7);
      weeklySeries.push({ week: w, label: `W${w}`, pct: from > today ? null : pct(tallyRange({ ...base, from, to: addDays(from, 6) })) });
    }
  }

  let mentor: ClientHome["mentor"] = null;
  if (data.mentorId) {
    const m = await repo.getProfile(data.mentorId);
    if (m) mentor = { id: m.id, fullName: m.fullName, preferredName: m.preferredName, avatarUrl: m.avatarUrl };
  }

  return {
    viewer,
    now: now.toISOString(),
    greeting: greetingFor(now, data.profile.timezone),
    data,
    summary,
    mentor,
    today,
    todayByPillar: PILLAR_ORDER.map((pillar) => ({ pillar, items: buildTimeline(items.filter((i) => i.habit.pillar === pillar)).flatMap((s) => s.items) })).filter((g) => g.items.length > 0),
    timeline: buildTimeline(items),
    nextUpId: nextUp(items, minutesOfDay(now, data.profile.timezone)),
    nowMinutes: minutesOfDay(now, data.profile.timezone),
    weekPct: pct(tallyRange({ ...base, from: addDays(today, -6), to: today })),
    todayCheckin: data.checkins.find((c) => c.date === today) ?? null,
    weeklySeries,
  };
}
