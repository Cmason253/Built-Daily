import type { ConsentRecord, ConsentType } from "../domain/agreements";
import type { DateKey } from "../domain/dates";
import type { BookingWindow, BusyRange, ClientOnboarding, OnboardingResponses, OnboardingStepKey } from "../domain/onboarding";
import type {
  ClientDataSet,
  ClientProfile,
  ClientStatus,
  CompletionStatus,
  DailyCheckin,
  Appointment,
  Assessment,
  AssessmentArea,
  CoachingSession,
  Goal,
  GoalCategory,
  GoalUpdate,
  BigThreeItem,
  Habit,
  HabitSchedule,
  MentorSettings,
  MentorTask,
  PriorityAction,
  PriorityLevel,
  Profile,
  ProgramTemplate,
  ProgramWeek,
} from "../domain/types";

export interface MessageSummary {
  clientId: string;
  unreadFromClient: number;
  last: { body: string; senderId: string | null; createdAt: string } | null;
}

export interface LoadOptions {
  /** Private mentor notes — coaches only. */
  includePrivateNotes: boolean;
  /** Payments — super_admin, or the client themself. */
  includePayments: boolean;
}

export interface CompletionInput {
  habitId: string;
  clientId: string;
  date: DateKey;
  status: CompletionStatus;
  valueNumeric: number | null;
  textResponse: string | null;
  clientNote: string | null;
  recordedBy: string;
}

export interface CheckinInput {
  clientId: string;
  date: DateKey;
  wentWell: string | null;
  challenge: string | null;
  tomorrowFocus: string | null;
  notes: string | null;
  mentorCheckinRequested: boolean;
}

export interface HabitFields {
  title: string;
  description: string | null;
  pillar: Habit["pillar"];
  completionType: Habit["completionType"];
  targetValue: number | null;
  targetUnit: string | null;
  isWorkout: boolean;
  endDate: DateKey | null;
  /** false removes the commitment entirely (only for commitments that never started). */
  isActive?: boolean;
  scheduledTime?: string | null;
  dayBlock?: Habit["dayBlock"];
  reminderTime?: string | null;
  clientCanAdjust?: boolean;
}

export interface NewHabitInput extends HabitFields {
  clientId: string;
  createdBy: string;
  startDate: DateKey;
  daysOfWeek: number[];
  oneTimeDate: DateKey | null;
}

export interface GoalFields {
  pillar: Goal["pillar"];
  category: GoalCategory;
  title: string;
  why: string | null;
  measurableOutcome: string | null;
  targetDate: DateKey | null;
  progressPct: number;
  status: Goal["status"];
  isPrimary: boolean;
}

export type SessionPatch = Partial<Pick<CoachingSession, "status" | "startedAt" | "completedAt" | "loggedMinutes" | "summaryDraft" | "summaryApprovedAt" | "summarySentAt">>;

export interface PriorityActionInput {
  mentorId: string;
  clientId: string;
  priorityKey: string;
  status: "completed" | "snoozed" | null;
  snoozedUntil: string | null;
  levelOverride?: PriorityLevel | null;
}

/**
 * Storage abstraction. Implementations: demo (in-memory) and supabase (RLS-enforced).
 * Authorization decisions are made by the DAL BEFORE calling a repository; the Supabase
 * implementation is additionally constrained by Row Level Security.
 */
/** A database refusal whose message is safe to show the user (e.g. "That time was just taken"). */
export class RepoUserError extends Error {}

export type ClientPreferencesPatch = Partial<
  Pick<ClientProfile, "occupation" | "isBusinessOwner" | "nutritionFeaturesEnabled" | "weightFeaturesEnabled" | "faithCommitmentsEnabled" | "aiProcessingEnabled" | "reminderEmails">
>;

export interface Repository {
  getProfile(userId: string): Promise<Profile | null>;
  listClientIdsForMentor(mentorId: string): Promise<string[]>;
  listAllClientIds(): Promise<string[]>;
  getMentorIdForClient(clientId: string): Promise<string | null>;
  getMentorSettings(mentorId: string): Promise<MentorSettings>;
  saveMentorSettings(settings: MentorSettings): Promise<void>;
  loadClients(clientIds: string[], opts: LoadOptions): Promise<ClientDataSet[]>;
  listMentorTasks(mentorId: string): Promise<MentorTask[]>;
  listPriorityActions(mentorId: string): Promise<PriorityAction[]>;

  getHabit(habitId: string): Promise<Habit | null>;
  getCheckin(checkinId: string): Promise<DailyCheckin | null>;
  getMentorTask(taskId: string): Promise<MentorTask | null>;

  createHabit(input: NewHabitInput): Promise<string>;
  /** Updates fields; when `schedules` is given it replaces the schedule history. */
  updateHabit(habitId: string, fields: HabitFields, schedules?: HabitSchedule[]): Promise<void>;
  /** Client-side: reminder always; time/section only when the mentor allowed it (RLS function in 0028). */
  adjustMyCommitment(clientId: string, habitId: string, input: { scheduledTime: string | null; dayBlock: Habit["dayBlock"]; reminderTime: string | null; setSchedule: boolean }): Promise<void>;
  setRestDay(input: { clientId: string; date: DateKey; on: boolean; createdBy: string }): Promise<void>;

  getGoal(goalId: string): Promise<Goal | null>;
  createGoal(input: GoalFields & { clientId: string; createdBy: string }): Promise<string>;
  updateGoal(goalId: string, fields: Partial<GoalFields>): Promise<void>;
  addMilestone(input: { goalId: string; clientId: string; title: string; dueDate: DateKey | null }): Promise<void>;
  setMilestoneCompleted(milestoneId: string, completed: boolean): Promise<void>;
  deleteMilestone(milestoneId: string): Promise<void>;
  addGoalUpdate(input: Omit<GoalUpdate, "id" | "createdAt"> & { clientId: string }): Promise<void>;
  saveBigThree(input: { clientId: string; weekStart: DateKey; items: BigThreeItem[] }): Promise<void>;

  upsertCompletion(input: CompletionInput): Promise<void>;
  deleteCompletion(habitId: string, date: DateKey): Promise<void>;
  upsertCheckin(input: CheckinInput): Promise<void>;
  acknowledgeCheckin(checkinId: string): Promise<void>;
  upsertPriorityAction(input: PriorityActionInput): Promise<void>;
  updateClientStatus(clientId: string, status: ClientStatus): Promise<void>;
  insertNote(input: { clientId: string; authorId: string; visibility: "private" | "client" | "summary"; body: string; sessionId?: string | null }): Promise<void>;
  getSession(sessionId: string): Promise<CoachingSession | null>;
  /** Returns the session for this appointment, creating it if needed. */
  ensureSession(input: { clientId: string; mentorId: string; appointmentId: string | null; weekNumber: number | null }): Promise<CoachingSession>;
  updateSession(sessionId: string, patch: SessionPatch): Promise<void>;
  setAppointmentStatus(appointmentId: string, status: Appointment["status"]): Promise<void>;
  insertMentorTask(input: Omit<MentorTask, "id" | "createdAt" | "completedAt">): Promise<void>;
  setMentorTaskCompleted(taskId: string, completed: boolean): Promise<void>;
  /** Mark messages in a client's conversation as read. from = whose messages ('client' → read by mentor). */
  markMessagesRead(clientId: string, from: "client" | "mentor"): Promise<void>;
  sendMessage(input: { clientId: string; mentorId: string; senderId: string; body: string }): Promise<void>;
  /** Per client: unread messages from the client, and the latest message (any sender). Drafts and deleted excluded. */
  messageSummaries(clientIds: string[]): Promise<MessageSummary[]>;
  /** The default program template with its weeks. */
  getTemplate(): Promise<ProgramTemplate>;
  saveTemplateWeek(templateId: string, week: ProgramWeek): Promise<void>;
  /** Upserts one week of a client's own program copy (including private mentor notes). */
  saveEnrollmentWeek(input: { enrollmentId: string; clientId: string; week: ProgramWeek }): Promise<void>;
  setWeekItemCompleted(input: { clientId: string; enrollmentId: string; weekNumber: number; itemId: string; done: boolean }): Promise<void>;
  getAssessment(assessmentId: string): Promise<Assessment | null>;
  /** Saves all eight ratings and stamps completion. The database refuses re-submission by clients. */
  submitAssessment(assessmentId: string, scores: Record<AssessmentArea, number>): Promise<void>;
  getOnboarding(clientId: string): Promise<ClientOnboarding | null>;
  /** Marks a step done (timestamp) and merges answers into responses. Never sets completedAt. */
  saveOnboardingStep(clientId: string, step: OnboardingStepKey, responses?: OnboardingResponses): Promise<void>;
  /** Coach fills in or corrects intake answers (any time, onboarding complete or not). Creates a completed record if none exists. */
  updateIntake(clientId: string, responses: OnboardingResponses): Promise<void>;
  /** Server-verified completion (all steps + required consents); creates the mentor task + notification. */
  completeOnboarding(clientId: string): Promise<void>;
  listConsents(userId: string): Promise<ConsentRecord[]>;
  recordConsent(input: { userId: string; type: ConsentType; version: string; granted: boolean; source: ConsentRecord["source"] }): Promise<void>;
  updateClientPreferences(clientId: string, patch: ClientPreferencesPatch): Promise<void>;
  /** The signed-in client's mentor booking window and busy ranges (no other clients' details). */
  getBookingContext(clientId: string, from: Date, to: Date): Promise<{ window: BookingWindow | null; busy: BusyRange[] }>;
  /** Books a weekly series; throws RepoUserError when the time is no longer available. */
  bookOnboardingSessions(clientId: string, starts: string[]): Promise<void>;
  /** Metadata only — never message bodies, notes or assessment answers. */
  writeAudit(entry: { actorId: string; action: string; entityType: string; entityId: string | null; clientId: string | null }): Promise<void>;
}
