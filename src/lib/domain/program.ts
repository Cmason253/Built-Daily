import { diffDays, type DateKey } from "./dates";
import type { Enrollment, ProgramWeek } from "./types";

export const DEFAULT_PROGRAM_WEEKS: ProgramWeek[] = [
  { weekNumber: 1, title: "Establish the Foundation", focusAreas: ["Personal assessment", "Define desired outcomes", "Identify obstacles", "Establish daily routines", "Set realistic fitness commitments", "Introduce accountability"] },
  { weekNumber: 2, title: "Build Discipline", focusAreas: ["Habit formation", "Time management", "Morning and evening routines", "Consistency", "Personal responsibility"] },
  { weekNumber: 3, title: "Strengthen the Body", focusAreas: ["Training consistency", "Nutrition habits", "Recovery", "Energy management", "Physical progress"] },
  { weekNumber: 4, title: "Midpoint Assessment", focusAreas: ["Review progress", "Compare baseline assessments", "Identify challenges", "Adjust commitments", "Reset priorities"] },
  { weekNumber: 5, title: "Build Professional Momentum", focusAreas: ["Career or business goals", "Productivity", "Leadership", "Prioritization", "Execution"] },
  { weekNumber: 6, title: "Balance and Sustainability", focusAreas: ["Work-life boundaries", "Family priorities", "Stress management habits", "Recovery", "Sustainable routines"] },
  { weekNumber: 7, title: "Raise the Standard", focusAreas: ["Long-term discipline", "Leadership", "Confidence", "Personal standards", "Responsibility"] },
  { weekNumber: 8, title: "Build the Future", focusAreas: ["Final assessment", "Review accomplishments", "Identify remaining challenges", "Create a 90-day continuation plan", "Discuss ongoing mentorship options"] },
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
