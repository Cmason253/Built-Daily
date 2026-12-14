import { addDays, diffDays, type DateKey } from "./dates";
import { ASSESSMENT_AREAS, type Assessment, type AssessmentArea } from "./types";

/**
 * Personal development self-assessment: a NON-CLINICAL coaching self-assessment. Clients rate their own
 * satisfaction 1–10 in eight areas at onboarding, week 4 and week 8. No scoring, thresholds, risk
 * levels or interpretation beyond showing the client's own numbers side by side.
 */
export const ASSESSMENT_DISCLAIMER =
  "A non-clinical coaching self-assessment. Rate your own satisfaction from 1 (not at all) to 10 (completely). There are no right answers, and it isn't a test or a health screening.";

export type AssessmentKind = Assessment["kind"];

export const ASSESSMENT_KINDS: Record<AssessmentKind, { label: string; short: string; color: string }> = {
  onboarding: { label: "Baseline", short: "Baseline", color: "#5a5a5a" },
  week_4: { label: "Week 4 midpoint", short: "Week 4", color: "#c5a76d" },
  week_8: { label: "Week 8 final", short: "Week 8", color: "#7fa58a" },
  custom: { label: "Check-in", short: "Check-in", color: "#8a8fb3" },
};

/** Days after program start each assessment is due (week 4 → day 25, week 8 → day 55 of 56). */
export const ASSESSMENT_DUE_OFFSETS: Record<Exclude<AssessmentKind, "custom">, number> = { onboarding: 0, week_4: 24, week_8: 54 };

/** Week 4 and week 8 open a few days early so clients can fill them in before their call. */
export const OPENS_DAYS_BEFORE_DUE = 3;

export function assessmentSchedule(programStart: DateKey): { kind: Exclude<AssessmentKind, "custom">; dueDate: DateKey }[] {
  return (Object.entries(ASSESSMENT_DUE_OFFSETS) as [Exclude<AssessmentKind, "custom">, number][]).map(([kind, offset]) => ({ kind, dueDate: addDays(programStart, offset) }));
}

/** Can the client fill this in today? The baseline is open as soon as it exists. */
export function isAssessmentOpen(a: Pick<Assessment, "kind" | "dueDate" | "completedAt">, today: DateKey): boolean {
  if (a.completedAt) return false;
  if (a.kind === "onboarding") return true;
  return diffDays(today, a.dueDate) <= OPENS_DAYS_BEFORE_DUE;
}

/** The assessment the client should do now (earliest open one), if any. */
export function currentAssessment(assessments: Assessment[], today: DateKey): (Assessment & { daysUntilDue: number }) | null {
  const a = assessments.filter((x) => isAssessmentOpen(x, today)).sort((x, y) => x.dueDate.localeCompare(y.dueDate))[0];
  return a ? { ...a, daysUntilDue: diffDays(today, a.dueDate) } : null;
}

export function isComplete(scores: Partial<Record<AssessmentArea, number>>): scores is Record<AssessmentArea, number> {
  return ASSESSMENT_AREAS.every((a) => Number.isInteger(scores[a.key]) && scores[a.key]! >= 1 && scores[a.key]! <= 10);
}

export interface ComparisonRow {
  key: AssessmentArea;
  area: string;
  onboarding: number | null;
  week4: number | null;
  week8: number | null;
  /** Latest completed rating minus baseline; null until there are two. */
  change: number | null;
}

/** Side-by-side self-ratings. Reported numbers only — no interpretation. */
export function compareAssessments(assessments: Assessment[]) {
  const done = (k: AssessmentKind) => assessments.find((a) => a.kind === k && a.completedAt) ?? null;
  const base = done("onboarding");
  const w4 = done("week_4");
  const w8 = done("week_8");
  const latest = w8 ?? w4;
  const rows: ComparisonRow[] = ASSESSMENT_AREAS.map(({ key, label }) => {
    const b = base?.scores[key] ?? null;
    const l = latest?.scores[key] ?? null;
    return { key, area: label, onboarding: b, week4: w4?.scores[key] ?? null, week8: w8?.scores[key] ?? null, change: b !== null && l !== null && latest !== base ? l - b : null };
  });
  const avg = (a: Assessment | null) => (a ? Math.round((ASSESSMENT_AREAS.reduce((s, x) => s + (a.scores[x.key] ?? 0), 0) / ASSESSMENT_AREAS.length) * 10) / 10 : null);
  const series = [
    ...(base ? [{ key: "onboarding", label: ASSESSMENT_KINDS.onboarding.short, color: ASSESSMENT_KINDS.onboarding.color }] : []),
    ...(w4 ? [{ key: "week4", label: ASSESSMENT_KINDS.week_4.short, color: ASSESSMENT_KINDS.week_4.color }] : []),
    ...(w8 ? [{ key: "week8", label: ASSESSMENT_KINDS.week_8.short, color: ASSESSMENT_KINDS.week_8.color }] : []),
  ];
  return {
    rows,
    series,
    hasBaseline: !!base,
    latestKind: latest ? latest.kind : null,
    averages: { onboarding: avg(base), week4: avg(w4), week8: avg(w8) },
  };
}
