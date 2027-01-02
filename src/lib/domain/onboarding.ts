import { addDays, diffDays, hhmmToMinutes, toDateKey, weekdayOf, zonedTimeToUtc, type DateKey } from "./dates";

export const ONBOARDING_STEPS = [
  { key: "account", title: "Create your account", blurb: "Your private BUILT DAILY account." },
  { key: "agreement", title: "Coaching agreement", blurb: "How the mentorship works and what we each commit to." },
  { key: "privacy", title: "Privacy", blurb: "What we collect, why, and your controls." },
  { key: "scope", title: "Scope & communication", blurb: "What coaching is and isn't, and how we stay in touch." },
  { key: "personal", title: "About you", blurb: "Your work, family, schedule and why now." },
  { key: "fitness", title: "Fitness readiness", blurb: "Where you're starting from physically." },
  { key: "goals", title: "Baseline goals", blurb: "Up to three goals to start with." },
  { key: "training", title: "Training & preferences", blurb: "When you train and which features you want." },
  { key: "sessions", title: "Weekly sessions", blurb: "Book your recurring 1:1 call." },
  { key: "program", title: "Your program", blurb: "Review the eight weeks and begin." },
] as const;

export type OnboardingStepKey = (typeof ONBOARDING_STEPS)[number]["key"];
export const ONBOARDING_STEP_KEYS = ONBOARDING_STEPS.map((s) => s.key) as OnboardingStepKey[];

export const ACTIVITY_LEVELS = {
  minimal: "Mostly inactive right now",
  light: "Light: walks, occasional activity",
  moderate: "Moderate: training 1–3× a week",
  active: "Active: training 4+× a week",
} as const;
export type ActivityLevel = keyof typeof ACTIVITY_LEVELS;

export const TRAINING_TIMES = {
  early: "Early morning (before 7)",
  morning: "Morning",
  midday: "Midday",
  evening: "Evening",
} as const;
export type TrainingTime = keyof typeof TRAINING_TIMES;

export interface PersonalAnswers {
  occupation: string;
  isBusinessOwner: boolean;
  familyResponsibilities: string;
  typicalDay: string;
  currentPriorities: string;
  whyNow: string;
  desiredOutcomes: string;
}

export interface FitnessAnswers {
  activityLevel: ActivityLevel;
  trainingExperience: string;
  fitnessGoals: string;
  equipment: string;
  sleepHours: number | null;
  nutritionHabits: string;
  /** Self-reported only. "Yes" means: please check with a qualified professional before training changes. */
  hasLimitations: boolean;
  limitationsNote: string;
}

export interface TrainingAnswers {
  days: number[];
  timeOfDay: TrainingTime;
  minutesPerSession: number;
}

export interface SessionAnswers {
  firstStartsAt: string;
  count: number;
}

/** The day's anchors (24-hour HH:MM), used to build the routine around real times. All optional. */
export interface DayAnchors {
  wakeTime: string | null;
  bedTime: string | null;
  workStart: string | null;
  workEnd: string | null;
}

/** Intake sections a mentor can fill in or correct after onboarding. */
export const INTAKE_SECTIONS = ["personal", "fitness", "training", "anchors"] as const;
export type IntakeSection = (typeof INTAKE_SECTIONS)[number];

export interface OnboardingResponses {
  personal?: PersonalAnswers;
  fitness?: FitnessAnswers;
  training?: TrainingAnswers;
  sessions?: SessionAnswers;
  anchors?: DayAnchors;
  /** Which sections a mentor last changed, when, and who: so it's clear what came from the client. */
  mentorEdits?: Partial<Record<IntakeSection, { at: string; by: string }>>;
}

export interface ClientOnboarding {
  clientId: string;
  steps: Partial<Record<OnboardingStepKey, string>>;
  responses: OnboardingResponses;
  completedAt: string | null;
  createdAt: string;
}

export function onboardingProgress(o: Pick<ClientOnboarding, "steps" | "completedAt">) {
  const done = ONBOARDING_STEP_KEYS.filter((k) => !!o.steps[k]).length;
  const next = o.completedAt ? null : (ONBOARDING_STEP_KEYS.find((k) => !o.steps[k]) ?? null);
  return { done, total: ONBOARDING_STEP_KEYS.length, pct: Math.round((done / ONBOARDING_STEP_KEYS.length) * 100), next };
}

/** A step can be opened when every step before it is done (completed steps stay reviewable). */
export function canOpenStep(o: Pick<ClientOnboarding, "steps">, key: OnboardingStepKey): boolean {
  const idx = ONBOARDING_STEP_KEYS.indexOf(key);
  return ONBOARDING_STEP_KEYS.slice(0, idx).every((k) => !!o.steps[k]);
}

export function isOnboarding(o: ClientOnboarding | null | undefined): o is ClientOnboarding {
  return !!o && !o.completedAt;
}

// ---------------------------------------------------------------------------
// Session booking
// ---------------------------------------------------------------------------

export interface BookingWindow {
  mentorId: string;
  timezone: string;
  workingDays: number[];
  unavailableDays: number[];
  workdayStart: string;
  workdayEnd: string;
  sessionDurationMinutes: number;
  bufferMinutes: number;
}

export interface BusyRange {
  startsAt: string;
  endsAt: string;
}

export interface SessionSlot {
  /** First session start, ISO UTC. */
  startsAt: string;
  /** Every weekly start in the series, ISO UTC. */
  series: string[];
  /** Mentor-local date of the first session. */
  day: DateKey;
}

const MIN_NOTICE_MS = 12 * 3_600_000;
const MAX_AHEAD_DAYS = 70;

function hhmm(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** How many weekly sessions fit between the first one and the end of the program (1–8). */
export function sessionCount(programEnd: DateKey | null, firstDay: DateKey): number {
  if (!programEnd) return 8;
  return Math.max(1, Math.min(8, Math.ceil((diffDays(firstDay, programEnd) + 1) / 7)));
}

/**
 * Weekly slots the client can book over the next `days` days: inside the mentor's working days and
 * hours, at least 12h ahead, and free (with buffer) for every week of the series. Same local time each
 * week, so DST changes don't move the call.
 */
export function sessionSlots(input: {
  window: BookingWindow;
  busy: BusyRange[];
  now: Date;
  programEnd: DateKey | null;
  days?: number;
  stepMinutes?: number;
}): SessionSlot[] {
  const { window: w, now } = input;
  const days = input.days ?? 14;
  const step = input.stepMinutes ?? 30;
  const dur = w.sessionDurationMinutes * 60_000;
  const buf = w.bufferMinutes * 60_000;
  const busy = input.busy.map((b) => [new Date(b.startsAt).getTime() - buf, new Date(b.endsAt).getTime() + buf] as const);
  const free = (s: number) => busy.every(([a, b]) => s + dur <= a || s >= b);
  const today = toDateKey(now, w.timezone);
  const startMin = hhmmToMinutes(w.workdayStart);
  const endMin = hhmmToMinutes(w.workdayEnd);
  const out: SessionSlot[] = [];

  for (let d = 0; d < days; d++) {
    const day = addDays(today, d);
    const dow = weekdayOf(day);
    if (!w.workingDays.includes(dow) || w.unavailableDays.includes(dow)) continue;
    const count = sessionCount(input.programEnd, day);
    for (let m = startMin; m + w.sessionDurationMinutes <= endMin; m += step) {
      const t = hhmm(m);
      const first = zonedTimeToUtc(day, t, w.timezone).getTime();
      if (first < now.getTime() + MIN_NOTICE_MS) continue;
      const series: number[] = [];
      for (let k = 0; k < count; k++) series.push(zonedTimeToUtc(addDays(day, 7 * k), t, w.timezone).getTime());
      if (series[series.length - 1]! > now.getTime() + MAX_AHEAD_DAYS * 86_400_000) continue;
      if (!series.every(free)) continue;
      out.push({ startsAt: new Date(first).toISOString(), series: series.map((s) => new Date(s).toISOString()), day });
    }
  }
  return out;
}
