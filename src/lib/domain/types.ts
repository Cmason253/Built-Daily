import type { ConsentRecord } from "./agreements";
import type { DateKey } from "./dates";
import type { ClientOnboarding } from "./onboarding";

export type Role = "super_admin" | "mentor" | "client";
export type Pillar = "mind" | "body" | "purpose" | "faith";
export type ClientStatus = "on_track" | "needs_check_in" | "priority_follow_up" | "paused" | "graduated";
export type CompletionType = "checkbox" | "number" | "duration" | "text" | "photo";
export type CompletionStatus = "completed" | "missed" | "excused" | "rescheduled";
export type PriorityLevel = "high" | "medium" | "low";

export const CLIENT_STATUSES: { value: ClientStatus; label: string }[] = [
  { value: "on_track", label: "On track" },
  { value: "needs_check_in", label: "Needs check-in" },
  { value: "priority_follow_up", label: "Priority follow-up" },
  { value: "paused", label: "Paused" },
  { value: "graduated", label: "Graduated" },
];

export const PILLAR_LABELS: Record<Pillar, string> = {
  mind: "Mind",
  body: "Body",
  purpose: "Purpose",
  faith: "Faith",
};

export interface Profile {
  id: string;
  email: string;
  fullName: string;
  preferredName: string | null;
  timezone: string;
  avatarUrl: string | null;
  roles: Role[];
  /** Set when an administrator turned this account's access off. */
  deactivatedAt?: string | null;
}

export interface ClientProfile {
  clientId: string;
  status: ClientStatus;
  occupation: string | null;
  isBusinessOwner: boolean | null;
  primaryGoals: string[];
  faithCommitmentsEnabled: boolean;
  nutritionFeaturesEnabled: boolean;
  weightFeaturesEnabled: boolean;
  aiProcessingEnabled: boolean;
  /** Reminder emails (daily commitments, check-ins, sessions). Missing = on. */
  reminderEmails?: boolean;
}

export interface Enrollment {
  id: string;
  clientId: string;
  mentorId: string | null;
  programName: string;
  startDate: DateKey;
  endDate: DateKey;
  status: "pending" | "active" | "paused" | "completed" | "cancelled";
  durationWeeks: number;
}

export const WEEK_ITEM_KINDS = {
  lesson: "Lesson",
  assignment: "Assignment",
  action_item: "Action item",
  video: "Video",
  document: "Document",
} as const;
export type WeekItemKind = keyof typeof WEEK_ITEM_KINDS;

/** Lessons, assignments, documents, videos and personal action items for one program week. */
export interface WeekItem {
  id: string;
  kind: WeekItemKind;
  title: string;
  description: string | null;
  /** https only. Videos and documents link out (Zoom/Drive/YouTube etc.); uploads arrive in Phase 4. */
  url: string | null;
}

export interface ProgramWeek {
  weekNumber: number;
  title: string;
  focusAreas: string[];
  content?: WeekItem[];
  /** Private to coaches. Never loaded for clients. */
  mentorNotes?: string | null;
  /** True when this client's week was edited away from the template. */
  customized?: boolean;
}

export interface ProgramTemplate {
  id: string;
  name: string;
  durationWeeks: number;
  weeks: ProgramWeek[];
}

export interface WeekItemCompletion {
  itemId: string;
  weekNumber: number;
  completedAt: string;
}

/** One version of a commitment's schedule. Edits close the current version and open a new one,
 *  so historical completion percentages never change retroactively. */
export interface HabitSchedule {
  from: DateKey;
  to: DateKey | null;
  daysOfWeek: number[];
  oneTimeDate: DateKey | null;
}

export interface Habit {
  id: string;
  clientId: string;
  title: string;
  description: string | null;
  pillar: Pillar;
  completionType: CompletionType;
  targetValue: number | null;
  targetUnit: string | null;
  isWorkout: boolean;
  startDate: DateKey;
  endDate: DateKey | null;
  /** 0 = Sunday … 6 = Saturday. Empty with oneTimeDate set = one-time commitment. */
  daysOfWeek: number[];
  oneTimeDate: DateKey | null;
  /** Schedule history (oldest first). When absent, daysOfWeek/oneTimeDate apply from startDate. */
  schedules?: HabitSchedule[];
  isActive: boolean;
  sortOrder: number;
  /** Local "HH:MM" the commitment is planned for (timeline). Null = anytime. */
  scheduledTime?: string | null;
  /** Section of the day; null = derived from the time. */
  dayBlock?: DayBlock | null;
  /** Local "HH:MM" to send a push reminder. Null = no reminder. */
  reminderTime?: string | null;
  /** The mentor lets the client move this commitment's time/section. */
  clientCanAdjust?: boolean;
}

export type DayBlock = "morning" | "work" | "family" | "evening";

export interface HabitCompletion {
  id: string;
  habitId: string;
  clientId: string;
  date: DateKey;
  status: CompletionStatus;
  valueNumeric: number | null;
  textResponse: string | null;
  clientNote: string | null;
  updatedAt: string;
}

export interface RestDay {
  clientId: string;
  date: DateKey;
}

export interface DailyCheckin {
  id: string;
  clientId: string;
  date: DateKey;
  wentWell: string | null;
  challenge: string | null;
  tomorrowFocus: string | null;
  notes: string | null;
  mentorCheckinRequested: boolean;
  mentorAcknowledgedAt: string | null;
  submittedAt: string;
}

export const ASSESSMENT_AREAS = [
  { key: "mentalWellbeing", label: "Mental well-being" },
  { key: "physicalFitness", label: "Physical fitness" },
  { key: "nutritionHabits", label: "Nutrition habits" },
  { key: "personalDiscipline", label: "Personal discipline" },
  { key: "professionalFulfillment", label: "Professional fulfillment" },
  { key: "workLifeBalance", label: "Work-life balance" },
  { key: "selfConfidence", label: "Self-confidence" },
  { key: "personalDirection", label: "Personal direction" },
] as const;
export type AssessmentArea = (typeof ASSESSMENT_AREAS)[number]["key"];

export interface Assessment {
  id: string;
  clientId: string;
  kind: "onboarding" | "week_4" | "week_8" | "custom";
  dueDate: DateKey;
  completedAt: string | null;
  scores: Partial<Record<AssessmentArea, number>>;
}

export interface Milestone {
  id: string;
  title: string;
  dueDate: DateKey | null;
  completedAt: string | null;
}

export interface Goal {
  id: string;
  clientId: string;
  pillar: Exclude<Pillar, "faith">;
  category: string;
  title: string;
  why: string | null;
  measurableOutcome: string | null;
  targetDate: DateKey | null;
  progressPct: number;
  status: "active" | "achieved" | "paused" | "dropped";
  isPrimary: boolean;
  milestones: Milestone[];
  /** Progress updates (client or mentor) and mentor feedback, oldest first. */
  updates?: GoalUpdate[];
}

export const GOAL_CATEGORIES = {
  business: "Business", career: "Career advancement", leadership: "Leadership", professional_habit: "Professional habit",
  productivity: "Productivity", financial_literacy: "Financial literacy", skill: "Skill development",
  fitness: "Fitness", personal: "Personal", mindset: "Mindset", family: "Family",
} as const;
export type GoalCategory = keyof typeof GOAL_CATEGORIES;

export interface GoalUpdate {
  id: string;
  goalId: string;
  authorId: string | null;
  kind: "progress" | "feedback";
  body: string;
  progressPct: number | null;
  createdAt: string;
}

export interface BigThreeItem {
  text: string;
  done: boolean;
}

/** The client's weekly "Big Three" professional priorities. weekStart is a Monday DateKey. */
export interface WeeklyPriorities {
  weekStart: DateKey;
  items: BigThreeItem[];
}

export interface Appointment {
  id: string;
  mentorId: string;
  clientId: string | null;
  kind: "discovery" | "mentorship" | "follow_up";
  startsAt: string;
  endsAt: string;
  status: "scheduled" | "completed" | "cancelled" | "no_show" | "rescheduled";
  meetingUrl: string | null;
}

export interface CoachingSession {
  id: string;
  clientId: string;
  mentorId: string;
  appointmentId: string | null;
  weekNumber: number | null;
  status: "scheduled" | "in_progress" | "completed" | "cancelled" | "no_show";
  startedAt: string | null;
  completedAt: string | null;
  loggedMinutes: number | null;
  /** Private to coaches until approved. */
  summaryDraft: string | null;
  summaryApprovedAt: string | null;
  summarySentAt: string | null;
}

export interface SessionNote {
  id: string;
  clientId: string;
  sessionId?: string | null;
  authorId: string | null;
  /** summary = in-session note for the client, coach-only until the summary is approved. */
  visibility: "private" | "client" | "summary";
  body: string;
  createdAt: string;
}

export interface Message {
  id: string;
  clientId: string;
  senderId: string | null;
  body: string;
  createdAt: string;
  readAt: string | null;
}

export interface Payment {
  id: string;
  clientId: string;
  description: string;
  amountCents: number;
  status: "scheduled" | "pending" | "succeeded" | "failed" | "refunded" | "partially_refunded" | "cancelled";
  dueDate: DateKey | null;
  paidAt: string | null;
  installmentNumber: number | null;
  installmentsTotal: number | null;
  productKind: "discovery_session" | "mentorship" | "membership" | "custom";
  /** Refunded so far (cents). Missing = 0. */
  refundedAmountCents?: number;
}

export interface WorkoutSession {
  id: string;
  clientId: string;
  performedOn: DateKey;
  kind: "strength" | "cardio" | "mobility" | "sport" | "other";
  title: string;
  durationMinutes: number | null;
  perceivedEffort: number | null;
}

export interface LifestyleLog {
  clientId: string;
  date: DateKey;
  sleepHours: number | null;
  energyLevel: number | null;
}

export interface MentorTask {
  id: string;
  mentorId: string;
  clientId: string | null;
  title: string;
  notes: string | null;
  priority: PriorityLevel;
  showInPriorities: boolean;
  dueDate: DateKey | null;
  completedAt: string | null;
  createdAt: string;
}

export interface PriorityAction {
  mentorId: string;
  clientId: string;
  priorityKey: string;
  status: "completed" | "snoozed" | null;
  snoozedUntil: string | null;
  levelOverride: PriorityLevel | null;
  updatedAt: string;
}

export interface MentorSettings {
  mentorId: string;
  timezone: string;
  workingDays: number[];
  unavailableDays: number[];
  morningReviewTime: string; // "07:30"
  afternoonReviewTime: string; // "16:30"
  weeklyPrepDay: number;
  sessionDurationMinutes: number;
  bufferMinutes: number;
  workdayStart: string; // "07:00"
  workdayEnd: string; // "17:30"
  /** Shown to clients outside working hours (Phase 4 messaging). */
  awayMessage: string | null;
}

export const DEFAULT_MENTOR_SETTINGS: Omit<MentorSettings, "mentorId"> = {
  timezone: "America/Los_Angeles",
  workingDays: [1, 2, 3, 4, 5],
  unavailableDays: [6],
  morningReviewTime: "07:30",
  afternoonReviewTime: "16:30",
  weeklyPrepDay: 0,
  sessionDurationMinutes: 45,
  bufferMinutes: 15,
  workdayStart: "07:00",
  workdayEnd: "17:30",
  awayMessage: "Thanks for the message. I reply during working hours, Monday through Friday. This isn't an emergency service — if you're in crisis, call or text 988, or 911 in an emergency.",
};

/** Everything the app needs about one client. Optional parts are omitted when the viewer may not see them. */
export interface ClientDataSet {
  profile: Profile;
  clientProfile: ClientProfile;
  mentorId: string | null;
  enrollment: Enrollment | null;
  programWeeks: ProgramWeek[];
  habits: Habit[];
  completions: HabitCompletion[];
  restDays: RestDay[];
  checkins: DailyCheckin[];
  assessments: Assessment[];
  goals: Goal[];
  appointments: Appointment[];
  notes: SessionNote[];
  messages: Message[];
  bigThree?: WeeklyPriorities[];
  /** Coaching sessions — coaches only (drafts are private). */
  sessions?: CoachingSession[];
  workouts: WorkoutSession[];
  lifestyle: LifestyleLog[];
  /** Only loaded for super_admin viewers and for the client themself. */
  payments?: Payment[];
  /** Null when the client was enrolled before onboarding existed or by an administrator. */
  onboarding?: ClientOnboarding | null;
  /** Client check-offs of assignments and action items in their program weeks. */
  weekItemCompletions?: WeekItemCompletion[];
  consents?: ConsentRecord[];
}
