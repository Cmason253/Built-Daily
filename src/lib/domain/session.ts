/**
 * Weekly mentorship session helpers. Pure functions.
 *
 * The summary draft is built ONLY from client-visible information (scores the client already sees,
 * client-visible notes, goals, commitments). Private mentor notes are never an input.
 */
import { addDays, type DateKey } from "./dates";
import type { Appointment, CoachingSession, Goal, Habit, SessionNote } from "./types";
import { describeSchedule } from "./accountability";

export const SESSION_SEGMENTS = [
  { key: "checkin", title: "Personal check-in", minutes: 5, prompt: "How are you, really? What's on your mind coming in?" },
  { key: "accountability", title: "Accountability review", minutes: 10, prompt: "What got done, what didn't, and what got in the way?" },
  { key: "body", title: "Fitness & lifestyle", minutes: 10, prompt: "Training, sleep, energy, nutrition habits." },
  { key: "purpose", title: "Professional development", minutes: 10, prompt: "Big Three, goals, the one bottleneck this week." },
  { key: "next", title: "Upcoming priorities", minutes: 10, prompt: "Commitments for next week. What does a win look like?" },
] as const;

export const SESSION_TOTAL_MINUTES = SESSION_SEGMENTS.reduce((a, s) => a + s.minutes, 0);

/** Which segment is active `elapsedMs` into the session (last one once over time). */
export function segmentAt(elapsedMs: number) {
  let start = 0;
  for (let i = 0; i < SESSION_SEGMENTS.length; i++) {
    const end = start + SESSION_SEGMENTS[i].minutes * 60_000;
    if (elapsedMs < end) return { index: i, remainingMs: end - elapsedMs, overtime: false };
    start = end;
  }
  return { index: SESSION_SEGMENTS.length - 1, remainingMs: 0, overtime: true };
}

/**
 * The appointment a session workspace should focus on: one in progress or starting within 12 hours,
 * then one completed in the last 12 hours (so the finished summary stays on screen), otherwise the next scheduled one, otherwise the most recent one still awaiting a completed session.
 */
export function pickSessionAppointment(appointments: Appointment[], sessions: CoachingSession[], now: Date): Appointment | null {
  const mentorship = appointments.filter((a) => a.kind !== "discovery").sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const t = now.getTime();
  const done = new Set(sessions.filter((s) => s.status === "completed" && s.summaryApprovedAt).map((s) => s.appointmentId));
  const open = sessions.find((s) => s.status === "in_progress" || (s.status === "completed" && !s.summaryApprovedAt));
  if (open?.appointmentId) {
    const a = mentorship.find((x) => x.id === open.appointmentId);
    if (a) return a;
  }
  const near = mentorship.find((a) => a.status === "scheduled" && new Date(a.endsAt).getTime() + 3 * 3_600_000 > t && new Date(a.startsAt).getTime() - 12 * 3_600_000 < t);
  if (near) return near;
  const recent = sessions
    .filter((x) => x.status === "completed" && x.completedAt && t - new Date(x.completedAt).getTime() < 12 * 3_600_000)
    .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""))[0];
  const recentAppt = recent && mentorship.find((a) => a.id === recent.appointmentId);
  if (recentAppt) return recentAppt;
  const next = mentorship.find((a) => a.status === "scheduled" && new Date(a.startsAt).getTime() > t);
  if (next) return next;
  return [...mentorship].reverse().find((a) => new Date(a.startsAt).getTime() < t && !done.has(a.id)) ?? null;
}

export interface SummaryInput {
  firstName: string;
  weekNumber: number | null;
  weekTitle: string | null;
  completion7d: number | null;
  pillars: { label: string; pct: number | null }[];
  /** "For summary" notes written during this session (private ones are filtered out). */
  clientNotes: Pick<SessionNote, "body" | "visibility">[];
  /** Commitments created or changed since the session started. */
  newCommitments: Habit[];
  goals: Goal[];
  nextSessionLabel: string | null;
  mentorFirstName: string;
}

export function draftSessionSummary(i: SummaryInput): string {
  const lines: string[] = [];
  lines.push(`${i.firstName},`, "");
  lines.push(`Thanks for today's session${i.weekNumber ? ` — week ${i.weekNumber}${i.weekTitle ? `, ${i.weekTitle}` : ""}` : ""}. Here's what we covered and what's next.`, "");

  if (i.completion7d !== null) {
    const parts = i.pillars.filter((p) => p.pct !== null).map((p) => `${p.label} ${p.pct}%`).join(" · ");
    lines.push("Where you are", `- Last 7 days: ${i.completion7d}% of scheduled commitments${parts ? ` (${parts})` : ""}.`, "");
  }

  // Never include private notes, even if one is passed in by mistake.
  const shared = i.clientNotes.filter((n) => n.visibility === "summary").map((n) => n.body.trim()).filter(Boolean);
  if (shared.length) {
    lines.push("What we discussed");
    for (const n of shared) lines.push(`- ${n.replace(/\s*\n\s*/g, " ")}`);
    lines.push("");
  }

  const active = i.goals.filter((g) => g.status === "active").sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary)).slice(0, 3);
  if (active.length) {
    lines.push("Goals");
    for (const g of active) {
      const nextMilestone = g.milestones.find((m) => !m.completedAt);
      lines.push(`- ${g.title}: ${g.progressPct}%${nextMilestone ? ` — next: ${nextMilestone.title}` : ""}`);
    }
    lines.push("");
  }

  if (i.newCommitments.length) {
    lines.push("New this week");
    for (const h of i.newCommitments) lines.push(`- ${h.title} (${describeSchedule(h.daysOfWeek, h.oneTimeDate)})`);
    lines.push("");
  }

  if (i.nextSessionLabel) lines.push(`Next session: ${i.nextSessionLabel}.`, "");
  lines.push("Better is built daily.", i.mentorFirstName);
  return lines.join("\n");
}

/** Milestones due in the next `days` days (incomplete), across goals. */
export function upcomingMilestones(goals: Goal[], today: DateKey, days = 14) {
  const until = addDays(today, days);
  return goals
    .filter((g) => g.status === "active")
    .flatMap((g) => g.milestones.filter((m) => !m.completedAt && m.dueDate && m.dueDate <= until).map((m) => ({ goal: g.title, ...m })))
    .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""));
}
