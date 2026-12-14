import type { DateKey } from "../domain/dates";
import type {
  ClientDataSet,
  ClientStatus,
  CompletionStatus,
  DailyCheckin,
  Appointment,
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
} from "../domain/types";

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
  /** Metadata only — never message bodies, notes or assessment answers. */
  writeAudit(entry: { actorId: string; action: string; entityType: string; entityId: string | null; clientId: string | null }): Promise<void>;
}
