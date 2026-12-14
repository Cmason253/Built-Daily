import { diffDays, type DateKey } from "./dates";
import type { Enrollment, ProgramWeek, WeekItem } from "./types";

const L = (id: string, kind: WeekItem["kind"], title: string, description: string): WeekItem => ({ id, kind, title, description, url: null });

/** The default BUILT DAILY eight-week program (spec §11). The live copy is editable in the program builder. */
export const DEFAULT_PROGRAM_WEEKS: ProgramWeek[] = [
  { weekNumber: 1, title: "Establish the Foundation", focusAreas: ["Personal assessment", "Define desired outcomes", "Identify obstacles", "Establish daily routines", "Set realistic fitness commitments", "Introduce accountability"], content: [
    L("w1-lesson", "lesson", "Start where you are", "Progress starts with an honest baseline. This week is about seeing your days clearly — not judging them."),
    L("w1-assign", "assignment", "Write your eight-week outcome", "In three sentences: what will be different in your mind, body and work by week eight? Bring it to your first session."),
    L("w1-action", "action_item", "Track one ordinary day", "Note what you actually did from waking to sleep. No changes yet — just observe."),
  ] },
  { weekNumber: 2, title: "Build Discipline", focusAreas: ["Habit formation", "Time management", "Morning and evening routines", "Consistency", "Personal responsibility"], content: [
    L("w2-lesson", "lesson", "Make it small enough to win", "Discipline is built by keeping small promises to yourself. Shrink each habit until skipping it feels silly."),
    L("w2-action", "action_item", "Design your first 30 minutes", "Write down your morning sequence and run it five days this week."),
  ] },
  { weekNumber: 3, title: "Strengthen the Body", focusAreas: ["Training consistency", "Nutrition habits", "Recovery", "Energy management", "Physical progress"], content: [
    L("w3-lesson", "lesson", "Consistency beats intensity", "Three steady sessions a week will outwork one heroic one. Recovery is part of the plan."),
    L("w3-assign", "assignment", "Energy audit", "Rate your energy at 10am, 2pm and 7pm for five days. Look for the pattern with your sleep and meals."),
  ] },
  { weekNumber: 4, title: "Midpoint Assessment", focusAreas: ["Review progress", "Compare baseline assessments", "Identify challenges", "Adjust commitments", "Reset priorities"], content: [
    L("w4-assign", "assignment", "Complete your week-4 self-assessment", "Eight quick ratings. We'll compare them with your baseline on our call."),
    L("w4-action", "action_item", "Keep, change, drop", "List one commitment to keep, one to change and one to drop for the second half."),
  ] },
  { weekNumber: 5, title: "Build Professional Momentum", focusAreas: ["Career or business goals", "Productivity", "Leadership", "Prioritization", "Execution"], content: [
    L("w5-lesson", "lesson", "The Big Three", "Each week, name the three outcomes that would make it a win at work. Protect time for them first."),
    L("w5-action", "action_item", "Block two focus sessions", "Put two 90-minute, phone-free work blocks on your calendar this week."),
  ] },
  { weekNumber: 6, title: "Balance and Sustainability", focusAreas: ["Work-life boundaries", "Family priorities", "Stress management habits", "Recovery", "Sustainable routines"], content: [
    L("w6-lesson", "lesson", "Boundaries are a schedule", "A boundary you don't put on the calendar is a wish. Decide when work ends and tell the people who need to know."),
    L("w6-action", "action_item", "Plan one fully present evening", "Choose an evening this week with no work and no phone at the table."),
  ] },
  { weekNumber: 7, title: "Raise the Standard", focusAreas: ["Long-term discipline", "Leadership", "Confidence", "Personal standards", "Responsibility"], content: [
    L("w7-assign", "assignment", "Write your personal standards", "Five lines that describe how you operate on your best ordinary day."),
  ] },
  { weekNumber: 8, title: "Build the Future", focusAreas: ["Final assessment", "Review accomplishments", "Identify remaining challenges", "Create a 90-day continuation plan", "Discuss ongoing mentorship options"], content: [
    L("w8-assign", "assignment", "Complete your week-8 self-assessment", "Your final ratings, side by side with where you started."),
    L("w8-action", "action_item", "Draft your 90-day plan", "Three goals, the weekly habits behind them, and how you'll stay accountable."),
  ] },
];

export interface ProgramPosition {
  /** 1-based, clamped to the program length. 0 = not started. */
  week: number;
  totalWeeks: number;
  dayOfProgram: number; // 1-based
  daysRemaining: number;
  /** 0–100 through the calendar of the program. */
  elapsedPct: number;
  started: boolean;
  finished: boolean;
}

export function programPosition(enrollment: Enrollment, today: DateKey): ProgramPosition {
  const totalDays = diffDays(enrollment.startDate, enrollment.endDate);
  const elapsed = diffDays(enrollment.startDate, today);
  const started = elapsed >= 0;
  const finished = today >= enrollment.endDate;
  const week = !started ? 0 : Math.min(enrollment.durationWeeks, Math.floor(elapsed / 7) + 1);
  return {
    week,
    totalWeeks: enrollment.durationWeeks,
    dayOfProgram: Math.max(0, Math.min(totalDays, elapsed + 1)),
    daysRemaining: Math.max(0, diffDays(today, enrollment.endDate)),
    elapsedPct: Math.max(0, Math.min(100, Math.round((Math.max(0, elapsed) / totalDays) * 100))),
    started,
    finished,
  };
}

export function weekTitle(weeks: ProgramWeek[], week: number): string | null {
  return (weeks.length ? weeks : DEFAULT_PROGRAM_WEEKS).find((w) => w.weekNumber === week)?.title ?? null;
}

/** Did a coach edit this client's week away from the template week? */
export function weekDiffers(a: ProgramWeek, b: ProgramWeek | undefined): boolean {
  if (!b) return true;
  const norm = (w: ProgramWeek) => JSON.stringify([w.title, w.focusAreas, (w.content ?? []).map((i) => [i.kind, i.title, i.description, i.url])]);
  return norm(a) !== norm(b);
}
