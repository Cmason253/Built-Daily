/**
 * Fictional demonstration data. No real people. Generated relative to `now` so the
 * demo always looks current, and deterministic (seeded PRNG) so tests are stable.
 * The same generator produces supabase/seed.sql (scripts/generate-seed-sql.ts).
 */
import { addDays, dateRange, startOfWeek, toDateKey, weekdayOf, zonedTimeToUtc, type DateKey } from "../domain/dates";
import { COACHING_AGREEMENT, COACHING_SCOPE, COMMUNICATION_BOUNDARIES, PRIVACY_NOTICE, type ConsentRecord } from "../domain/agreements";
import { ONBOARDING_STEP_KEYS, type ClientOnboarding } from "../domain/onboarding";
import { DEFAULT_PROGRAM_WEEKS } from "../domain/program";
import { stageChangeSummary, type Lead, type LeadActivity } from "../domain/crm";

/** A CRM lead in demo mode. Leads written by the contact and enrollment flows only set the basics. */
export type DemoLead = Pick<Lead, "id" | "fullName" | "email" | "phone" | "convertedClientId" | "createdAt"> & { stage: string } & Partial<Omit<Lead, "stage">>;
import {
  DEFAULT_MENTOR_SETTINGS,
  type Appointment,
  type Assessment,
  type AssessmentArea,
  type ClientProfile,
  type CoachingSession,
  type DailyCheckin,
  type Enrollment,
  type Goal,
  type Habit,
  type HabitCompletion,
  type LifestyleLog,
  type MentorSettings,
  type MentorTask,
  type Message,
  type Payment,
  type PriorityAction,
  type ProgramTemplate,
  type ProgramWeek,
  type Profile,
  type RestDay,
  type SessionNote,
  type WeeklyPriorities,
  type WorkoutSession,
} from "../domain/types";

export interface DemoDatabase {
  generatedAt: string;
  profiles: Profile[];
  clientProfiles: ClientProfile[];
  assignments: { mentorId: string; clientId: string }[];
  mentorSettings: MentorSettings[];
  enrollments: Enrollment[];
  habits: Habit[];
  completions: HabitCompletion[];
  restDays: RestDay[];
  checkins: DailyCheckin[];
  assessments: Assessment[];
  goals: Goal[];
  bigThree: (WeeklyPriorities & { clientId: string })[];
  appointments: Appointment[];
  notes: SessionNote[];
  sessions: CoachingSession[];
  messages: Message[];
  payments: Payment[];
  workouts: WorkoutSession[];
  lifestyle: LifestyleLog[];
  mentorTasks: MentorTask[];
  priorityActions: PriorityAction[];
  onboarding: ClientOnboarding[];
  consents: ConsentRecord[];
  templates: ProgramTemplate[];
  enrollmentWeeks: { enrollmentId: string; clientId: string; week: ProgramWeek }[];
  weekItemCompletions: { clientId: string; enrollmentId: string; itemId: string; weekNumber: number; completedAt: string }[];
  auditLogs: AuditEntry[];
  /** Public enrollment (demo mode): applications, CRM leads, installment subscriptions, webhook events. */
  applications: DemoApplication[];
  leads: DemoLead[];
  leadActivities: LeadActivity[];
  subscriptions: { id: string; clientId: string; enrollmentId: string; total: number; paid: number; status: "active" | "past_due" | "completed" | "canceled" }[];
  stripeEvents: { id: string; status: "received" | "processed" | "failed" | "ignored" }[];
  /** Group chat (demo mode). */
  community: {
    open: boolean;
    members: { userId: string; displayName: string; guidelinesVersion: string; joinedAt: string; lastReadAt: string; mutedUntil: string | null; removedAt: string | null }[];
    messages: { id: string; authorId: string; body: string | null; photoPath: string | null; photoWidth: number | null; photoHeight: number | null; createdAt: string }[];
    reactions: { messageId: string; userId: string; kind: "heart" | "thumbs_up" | "haha" | "emphasis" | "fire" | "muscle" }[];
    reports: { id: string; messageId: string; reporterId: string; reason: string | null; createdAt: string; resolvedAt: string | null }[];
  };
}

export interface DemoApplication {
  id: string;
  leadId: string;
  planId: string;
  fullName: string;
  email: string;
  phone: string | null;
  timezone: string;
  answers: Record<string, unknown>;
  status: "submitted" | "checkout_started" | "provisioned" | "failed" | "cancelled";
  checkoutSessionId: string | null;
  clientId: string | null;
  enrollmentId: string | null;
  createdAt: string;
}

/** Mentorship payment options (same ids and prices as the generated SQL seed). */
export const DEMO_MENTORSHIP_PLANS = [
  { id: "00000000-0000-4000-9000-000000000022", name: "Paid in full", kind: "one_time" as const, totalCents: 80000, installmentCount: 1, installmentCents: 80000, interval: null, currency: "usd" },
  { id: "00000000-0000-4000-9000-000000000023", name: "Two payments", kind: "installments" as const, totalCents: 84000, installmentCount: 2, installmentCents: 42000, interval: "month" as const, currency: "usd" },
  { id: "00000000-0000-4000-9000-000000000024", name: "Eight weekly payments", kind: "installments" as const, totalCents: 88000, installmentCount: 8, installmentCents: 11000, interval: "week" as const, currency: "usd" },
];

export interface AuditEntry {
  actorId: string;
  action: string;
  entityType: string;
  entityId: string | null;
  clientId: string | null;
  createdAt: string;
}

export const DEMO_IDS = {
  mentor: "00000000-0000-4000-8000-000000000001",
  marcus: "00000000-0000-4000-8000-000000000101",
  danielle: "00000000-0000-4000-8000-000000000102",
  james: "00000000-0000-4000-8000-000000000103",
  priya: "00000000-0000-4000-8000-000000000104",
  tom: "00000000-0000-4000-8000-000000000105",
  alex: "00000000-0000-4000-8000-000000000106",
} as const;

const BIG_THREE: Record<string, string[]> = {
  [DEMO_IDS.marcus]: ["Hand off Monday scheduling to Luis", "Price the Kent commercial bid", "Review Q1 crew capacity"],
  [DEMO_IDS.danielle]: ["Draft new weekly meeting agenda", "1:1s with both shift leads", "Close the vendor contract review"],
  [DEMO_IDS.james]: ["Ten prospecting calls before noon, Tue–Thu", "Forecast review with regional VP", "Block Friday afternoon for pipeline cleanup"],
  [DEMO_IDS.priya]: ["Interview two second-in-command candidates", "Document the listing checklist", "Quarterly numbers to the team"],
  [DEMO_IDS.tom]: ["Confirm workshop venue and date", "Send invitations to top 40 clients", "Write the 90-day continuation plan"],
};
const BIG_THREE_PROGRESS: Record<string, string> = {
  [DEMO_IDS.marcus]: "Luis ran scheduling Monday and Tuesday without me.",
  [DEMO_IDS.danielle]: "New agenda cut the meeting from 70 to 45 minutes.",
  [DEMO_IDS.james]: "Pipeline review done, behind on call blocks.",
  [DEMO_IDS.priya]: "Shortlisted two internal candidates.",
  [DEMO_IDS.tom]: "Venue confirmed. Invitations drafted.",
};

export const DEMO_TEMPLATE_ID = "00000000-0000-4000-8000-000000000201";
export const DEMO_EMAIL_DOMAIN = "demo.builtdaily.test";

// Deterministic PRNG (mulberry32)
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface ClientSpec {
  id: string;
  fullName: string;
  preferredName?: string;
  email: string;
  timezone: string;
  occupation: string;
  isBusinessOwner: boolean;
  status: ClientProfile["status"];
  primaryGoals: string[];
  dayIndex: number; // days since program start (0-based)
  recentRate: number; // completion probability, last 7 days
  earlierRate: number;
  checkinRate: number;
  faith?: boolean;
  weightFeatures?: boolean;
  sessionSlot: { k: number; time: string };
  paymentPlan: "full" | "two" | "weekly";
  seed: number;
}

const CLIENTS: ClientSpec[] = [
  {
    id: DEMO_IDS.marcus, fullName: "Marcus Reed", email: `marcus@${DEMO_EMAIL_DOMAIN}`, timezone: "America/Los_Angeles",
    occupation: "Owner, residential roofing company", isBusinessOwner: true, status: "on_track",
    primaryGoals: ["Delegate daily scheduling to an operations lead", "Train 3x per week without missing", "Home for dinner 5 nights a week"],
    dayIndex: 38, recentRate: 0.84, earlierRate: 0.74, checkinRate: 0.86, faith: true, sessionSlot: { k: 0, time: "14:00" }, paymentPlan: "full", seed: 11,
  },
  {
    id: DEMO_IDS.danielle, fullName: "Danielle Ortiz", email: `danielle@${DEMO_EMAIL_DOMAIN}`, timezone: "America/Los_Angeles",
    occupation: "Director of Operations, logistics firm", isBusinessOwner: false, status: "needs_check_in",
    primaryGoals: ["Lead a calmer weekly team meeting", "Strength train twice per week", "Protect a consistent 5:30 AM morning routine"],
    dayIndex: 17, recentRate: 0.7, earlierRate: 0.78, checkinRate: 0.82, weightFeatures: false, sessionSlot: { k: 1, time: "12:00" }, paymentPlan: "two", seed: 22,
  },
  {
    id: DEMO_IDS.james, fullName: "James Whitaker", email: `james@${DEMO_EMAIL_DOMAIN}`, timezone: "America/Los_Angeles",
    occupation: "Regional Sales Manager, software", isBusinessOwner: false, status: "priority_follow_up",
    primaryGoals: ["Hit Q1 pipeline target without weekend work", "Lose the afternoon energy crash", "Read 12 books this year"],
    dayIndex: 9, recentRate: 0.45, earlierRate: 0.7, checkinRate: 0.7, sessionSlot: { k: 1, time: "09:00" }, paymentPlan: "weekly", seed: 33,
  },
  {
    id: DEMO_IDS.priya, fullName: "Priya Nair", email: `priya@${DEMO_EMAIL_DOMAIN}`, timezone: "America/Chicago",
    occupation: "Managing Broker, real estate", isBusinessOwner: true, status: "on_track",
    primaryGoals: ["Build a second-in-command for the brokerage", "Run a sub-25 minute 5K", "Two device-free evenings per week"],
    dayIndex: 26, recentRate: 0.88, earlierRate: 0.82, checkinRate: 0.9, sessionSlot: { k: 2, time: "15:00" }, paymentPlan: "full", seed: 44,
  },
  {
    id: DEMO_IDS.tom, fullName: "Thomas Becker", preferredName: "Tom", email: `tom@${DEMO_EMAIL_DOMAIN}`, timezone: "America/Los_Angeles",
    occupation: "Financial advisor, independent practice", isBusinessOwner: true, status: "on_track",
    primaryGoals: ["Launch a quarterly client workshop", "Maintain 4 training sessions per week", "Finalize a 90-day continuation plan"],
    dayIndex: 51, recentRate: 0.96, earlierRate: 0.85, checkinRate: 0.95, sessionSlot: { k: 1, time: "16:00" }, paymentPlan: "weekly", seed: 55,
  },
];

const WENT_WELL = [
  "Finished the hardest task before 10 AM.",
  "Got the workout in before the kids woke up.",
  "Stayed off my phone at dinner.",
  "Hit my protein and water targets.",
  "Delegated the scheduling call instead of doing it myself.",
  "Stuck to the evening shutdown routine.",
  "Great conversation with my team lead.",
];
const CHALLENGES = [
  "Afternoon energy dipped hard around 3 PM.",
  "Back-to-back meetings pushed my reading to late.",
  "Skipped the stretch after training.",
  "Travel day threw off the routine.",
  "Hard to stop checking email after 8 PM.",
  "Kids were sick, sleep was short.",
];
const FOCUS = [
  "Finish the proposal draft.",
  "Lower body session + 10 minutes of mobility.",
  "Prep the weekly team meeting agenda.",
  "Protect the 5:30 AM start.",
  "One-on-one with my operations lead.",
  "Close the open quotes.",
];

export function generateDemoDatabase(now: Date = new Date()): DemoDatabase {
  const mentorTz = DEFAULT_MENTOR_SETTINGS.timezone;
  let counter = 1000;
  const uid = () => `00000000-0000-4000-8000-${(counter++).toString(16).padStart(12, "0")}`;
  const iso = (d: Date) => d.toISOString();
  const at = (day: DateKey, hhmm: string, tz: string) => iso(zonedTimeToUtc(day, hhmm, tz));

  const db: DemoDatabase = {
    generatedAt: iso(now),
    profiles: [],
    clientProfiles: [],
    assignments: [],
    mentorSettings: [{ mentorId: DEMO_IDS.mentor, ...DEFAULT_MENTOR_SETTINGS }],
    enrollments: [],
    habits: [],
    completions: [],
    restDays: [],
    checkins: [],
    assessments: [],
    goals: [],
    bigThree: [],
    appointments: [],
    notes: [],
    sessions: [],
    messages: [],
    payments: [],
    workouts: [],
    lifestyle: [],
    mentorTasks: [],
    priorityActions: [],
    onboarding: [],
    consents: [],
    templates: [{ id: DEMO_TEMPLATE_ID, name: "BUILT DAILY Eight-Week Private Mentorship", durationWeeks: 8, weeks: structuredClone(DEFAULT_PROGRAM_WEEKS) }],
    enrollmentWeeks: [],
    weekItemCompletions: [],
    applications: [],
    leads: [],
    leadActivities: [],
    subscriptions: [],
    stripeEvents: [],
    community: { open: true, members: [], messages: [], reactions: [], reports: [] },
    auditLogs: [],
  };

  db.profiles.push({
    id: DEMO_IDS.mentor,
    email: `corey@${DEMO_EMAIL_DOMAIN}`,
    fullName: "Corey Mason",
    preferredName: "Corey",
    timezone: mentorTz,
    avatarUrl: null,
    roles: ["super_admin", "mentor"],
  });

  const mentorToday = toDateKey(now, mentorTz);
  const workingDays = DEFAULT_MENTOR_SETTINGS.workingDays;

  /** k-th upcoming working-day slot (k = 0 → first) at least 60 min from now. */
  const sessionSlot = (k: number, hhmm: string) => {
    let found = -1;
    for (let i = 0; i < 21; i++) {
      const day = addDays(mentorToday, i);
      if (!workingDays.includes(weekdayOf(day))) continue;
      const start = zonedTimeToUtc(day, hhmm, mentorTz);
      if (start.getTime() < now.getTime() + 60 * 60_000) continue;
      if (++found === k) return start;
    }
    return zonedTimeToUtc(addDays(mentorToday, 7), hhmm, mentorTz);
  };

  for (const spec of CLIENTS) {
    const rand = rng(spec.seed);
    const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)]!;
    const tz = spec.timezone;
    const today = toDateKey(now, tz);
    const yesterday = addDays(today, -1);
    const start = addDays(today, -spec.dayIndex);
    const end = addDays(start, 56);
    const minutesNow = Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(now)) * 60;

    db.profiles.push({
      id: spec.id,
      email: spec.email,
      fullName: spec.fullName,
      preferredName: spec.preferredName ?? null,
      timezone: tz,
      avatarUrl: null,
      roles: ["client"],
    });
    db.clientProfiles.push({
      clientId: spec.id,
      status: spec.status,
      occupation: spec.occupation,
      isBusinessOwner: spec.isBusinessOwner,
      primaryGoals: spec.primaryGoals,
      faithCommitmentsEnabled: !!spec.faith,
      nutritionFeaturesEnabled: true,
      weightFeaturesEnabled: spec.weightFeatures ?? true,
      aiProcessingEnabled: false,
    });
    db.assignments.push({ mentorId: DEMO_IDS.mentor, clientId: spec.id });
    const enrollment: Enrollment = {
      id: uid(),
      clientId: spec.id,
      mentorId: DEMO_IDS.mentor,
      programName: "Eight-Week Private Mentorship",
      startDate: start,
      endDate: end,
      status: "active",
      durationWeeks: 8,
    };
    db.enrollments.push(enrollment);
    // Each client gets their own copy of the program weeks, customisable by the mentor.
    for (const w of DEFAULT_PROGRAM_WEEKS) db.enrollmentWeeks.push({ enrollmentId: enrollment.id, clientId: spec.id, week: { ...structuredClone(w), mentorNotes: null } });
    // Assignments and action items from finished weeks are mostly checked off (own PRNG so other demo data is unchanged).
    const programRand = rng(spec.seed + 1000);
    for (const w of DEFAULT_PROGRAM_WEEKS.filter((x) => (x.weekNumber) * 7 <= spec.dayIndex)) {
      for (const item of (w.content ?? []).filter((i) => i.kind === "assignment" || i.kind === "action_item")) {
        if (programRand() < spec.earlierRate) db.weekItemCompletions.push({ clientId: spec.id, enrollmentId: enrollment.id, itemId: item.id, weekNumber: w.weekNumber, completedAt: at(addDays(start, w.weekNumber * 7 - 2), "20:00", tz) });
      }
    }
    if (spec.id === DEMO_IDS.marcus) {
      const w6 = db.enrollmentWeeks.find((x) => x.clientId === spec.id && x.week.weekNumber === 6)!.week;
      w6.content = [...(w6.content ?? []), { id: "marcus-w6-handoff", kind: "action_item", title: "Hand Monday scheduling to your ops lead", description: "Walk them through it Friday; stay out of it Monday unless they ask.", url: null }];
      w6.mentorNotes = "Delegation is the lever this week. He tends to take it back by Wednesday. Ask what he let go of.";
    }

    // ---------------- Onboarding (completed before the program started) ----------------
    const onboardedAt = at(addDays(start, -3), "19:00", tz);
    db.onboarding.push({
      clientId: spec.id,
      steps: Object.fromEntries(ONBOARDING_STEP_KEYS.map((k) => [k, onboardedAt])),
      responses: {
        personal: {
          occupation: spec.occupation, isBusinessOwner: spec.isBusinessOwner, familyResponsibilities: "Married, two kids in school.",
          typicalDay: "Up early, work 8–6, family evenings.", currentPriorities: spec.primaryGoals.join("; "),
          whyNow: "I want structure and someone holding me to it.", desiredOutcomes: spec.primaryGoals.join("; "),
        },
      },
      completedAt: onboardedAt,
      createdAt: at(addDays(start, -4), "12:00", tz),
    });
    for (const doc of [COACHING_AGREEMENT, PRIVACY_NOTICE, COACHING_SCOPE, COMMUNICATION_BOUNDARIES]) {
      db.consents.push({ id: uid(), userId: spec.id, consentType: doc.type, documentVersion: doc.version, granted: true, grantedAt: onboardedAt, revokedAt: null, source: "onboarding" });
    }

    // ---------------- Commitments ----------------
    const H = (h: Partial<Habit> & Pick<Habit, "title" | "pillar" | "daysOfWeek">): Habit => ({
      id: uid(),
      clientId: spec.id,
      description: null,
      completionType: "checkbox",
      targetValue: null,
      targetUnit: null,
      isWorkout: false,
      startDate: start,
      endDate: null,
      oneTimeDate: null,
      isActive: true,
      sortOrder: 0,
      ...h,
    });
    const daily = [0, 1, 2, 3, 4, 5, 6];
    const weekdays = [1, 2, 3, 4, 5];
    const habits: Habit[] = [
      H({ title: "Morning routine", description: "Wake, hydrate, 10 minutes of planning before screens.", pillar: "mind", daysOfWeek: daily, sortOrder: 1, scheduledTime: "05:30", reminderTime: "05:30" }),
      H({ title: "Journal", description: "Five minutes. One win, one lesson.", pillar: "mind", daysOfWeek: daily, sortOrder: 2, scheduledTime: "05:45", clientCanAdjust: true }),
      H({ title: "Read", pillar: "mind", completionType: "number", targetValue: 10, targetUnit: "pages", daysOfWeek: weekdays, sortOrder: 3, scheduledTime: "21:00", clientCanAdjust: true }),
      H({
        title: spec.id === DEMO_IDS.priya ? "Run" : "Strength training",
        description: "Follow the assigned session. Log it when done.",
        pillar: "body", isWorkout: true,
        daysOfWeek: spec.id === DEMO_IDS.tom ? [1, 2, 4, 6] : spec.id === DEMO_IDS.danielle ? [2, 4]
          // James: always scheduled yesterday so the "workout not logged" scenario shows any day of the week.
          : spec.id === DEMO_IDS.james ? [...new Set([1, 3, 5, weekdayOf(yesterday)])].sort() : [1, 3, 5],
        completionType: "duration", targetValue: 45, targetUnit: "min", sortOrder: 4, scheduledTime: "06:00",
      }),
      H({ title: "Hydration", pillar: "body", completionType: "number", targetValue: 3, targetUnit: "liters", daysOfWeek: daily, sortOrder: 5 }),
      H({ title: "Lights out by 10:30", pillar: "body", daysOfWeek: [0, 1, 2, 3, 4], sortOrder: 6, scheduledTime: "22:30" }),
      H({ title: "Most important professional task", description: "Finish the one task that moves the business or career forward.", pillar: "purpose", daysOfWeek: weekdays, sortOrder: 7, scheduledTime: "08:30", dayBlock: "work" }),
      H({ title: "Family dinner, phone away", pillar: "purpose", daysOfWeek: daily, sortOrder: 8, scheduledTime: "18:00" }),
      H({ title: "Evening preparation", description: "Set tomorrow's top three.", pillar: "purpose", daysOfWeek: [0, 1, 2, 3, 4], sortOrder: 9, scheduledTime: "20:30" }),
    ];
    if (spec.faith) {
      habits.push(H({ title: "Scripture & reflection", description: "Optional faith commitment requested by client.", pillar: "faith", daysOfWeek: daily, sortOrder: 0, scheduledTime: "05:20" }));
    }
    db.habits.push(...habits);

    // Rest day: one recovery day in the last week for Tom (demonstrates excused workout).
    if (spec.id === DEMO_IDS.tom) {
      const restDay = dateRange(addDays(today, -6), yesterday).find((d) => habits[3]!.daysOfWeek.includes(weekdayOf(d)));
      if (restDay) db.restDays.push({ clientId: spec.id, date: restDay });
    }

    // ---------------- Completion history ----------------
    for (const day of dateRange(start, today)) {
      const recent = day >= addDays(today, -6);
      const rate = recent ? spec.recentRate : spec.earlierRate;
      for (const h of habits) {
        if (!h.daysOfWeek.includes(weekdayOf(day))) continue;
        let done: boolean;
        if (day === today) {
          // Morning items are done if it's after 9 AM local time.
          done = minutesNow >= 9 * 60 && h.sortOrder <= 2 && rand() < rate + 0.1;
        } else if (spec.id === DEMO_IDS.james && h.isWorkout && day === yesterday) {
          done = false; // scenario: scheduled workout not logged yesterday
        } else {
          done = rand() < rate;
        }
        if (!done) {
          if (day !== today && rand() < 0.03) {
            db.completions.push({ id: uid(), habitId: h.id, clientId: spec.id, date: day, status: "excused", valueNumeric: null, textResponse: null, clientNote: "Travel day", updatedAt: at(day, "20:00", tz) });
          }
          continue;
        }
        const value = h.completionType === "number" ? h.targetValue! + Math.round(rand() * 5) : h.completionType === "duration" ? 35 + Math.round(rand() * 25) : null;
        db.completions.push({
          id: uid(), habitId: h.id, clientId: spec.id, date: day, status: "completed",
          valueNumeric: value, textResponse: null, clientNote: null, updatedAt: at(day, h.sortOrder <= 3 ? "07:15" : "19:30", tz),
        });
        if (h.isWorkout) {
          db.workouts.push({
            id: uid(), clientId: spec.id, performedOn: day,
            kind: spec.id === DEMO_IDS.priya ? "cardio" : "strength",
            title: spec.id === DEMO_IDS.priya ? pick(["Easy 5K", "Tempo run", "Intervals 6x400m"]) : pick(["Lower body A", "Upper body A", "Full body B", "Push / pull"]),
            durationMinutes: value, perceivedEffort: 6 + Math.round(rand() * 3),
          });
        }
      }
    }

    // ---------------- Evening check-ins ----------------
    for (const day of dateRange(start, yesterday)) {
      const forcedMissing = spec.id === DEMO_IDS.james && day >= addDays(today, -2);
      const forcedPresent = spec.id === DEMO_IDS.danielle && day === yesterday;
      if (forcedMissing || (!forcedPresent && rand() > spec.checkinRate)) continue;
      const requested = spec.id === DEMO_IDS.danielle && day === yesterday;
      db.checkins.push({
        id: uid(), clientId: spec.id, date: day,
        wentWell: pick(WENT_WELL),
        challenge: requested ? "Big week at work and two travel days. Struggling to keep the morning routine — would like to adjust the plan." : pick(CHALLENGES),
        tomorrowFocus: pick(FOCUS),
        notes: null,
        mentorCheckinRequested: requested,
        mentorAcknowledgedAt: null,
        submittedAt: at(day, "21:10", tz),
      });
    }

    // ---------------- Lifestyle (sleep/energy) ----------------
    for (const day of dateRange(addDays(today, -20), yesterday)) {
      if (day < start || rand() > 0.75) continue;
      db.lifestyle.push({ clientId: spec.id, date: day, sleepHours: Math.round((6 + rand() * 2.2) * 10) / 10, energyLevel: 5 + Math.round(rand() * 4) });
    }

    // ---------------- Assessments (non-clinical self-assessment) ----------------
    const baseline = () => 3 + Math.round(rand() * 3);
    const areas: AssessmentArea[] = ["mentalWellbeing", "physicalFitness", "nutritionHabits", "personalDiscipline", "professionalFulfillment", "workLifeBalance", "selfConfidence", "personalDirection"];
    const onboardingScores = Object.fromEntries(areas.map((a) => [a, baseline()])) as Record<AssessmentArea, number>;
    db.assessments.push({ id: uid(), clientId: spec.id, kind: "onboarding", dueDate: start, completedAt: at(start, "19:00", tz), scores: onboardingScores });
    const week4Due = addDays(start, 24);
    const week4Done = spec.dayIndex > 24 && spec.id !== DEMO_IDS.priya;
    db.assessments.push({
      id: uid(), clientId: spec.id, kind: "week_4", dueDate: week4Due,
      completedAt: week4Done ? at(addDays(week4Due, -1), "20:00", tz) : null,
      scores: week4Done ? (Object.fromEntries(areas.map((a) => [a, Math.min(10, onboardingScores[a] + 1 + Math.round(rand() * 2))])) as Record<AssessmentArea, number>) : {},
    });
    db.assessments.push({ id: uid(), clientId: spec.id, kind: "week_8", dueDate: addDays(start, 54), completedAt: null, scores: {} });

    // ---------------- Appointments ----------------
    const weekNow = Math.floor(spec.dayIndex / 7) + 1;
    const [sh, sm] = spec.sessionSlot.time.split(":").map(Number);
    for (let w = 1; w < weekNow; w++) {
      const day = addDays(start, (w - 1) * 7 + 2);
      const startsAt = zonedTimeToUtc(day, spec.sessionSlot.time, mentorTz);
      const id = uid();
      const endsAt = new Date(startsAt.getTime() + 45 * 60_000);
      db.appointments.push({ id, mentorId: DEMO_IDS.mentor, clientId: spec.id, kind: "mentorship", startsAt: iso(startsAt), endsAt: iso(endsAt), status: "completed", meetingUrl: "https://meet.google.com/demo-builtdaily" });
      const approved = iso(new Date(endsAt.getTime() + 60 * 60_000));
      db.sessions.push({
        id: uid(), clientId: spec.id, mentorId: DEMO_IDS.mentor, appointmentId: id, weekNumber: w, status: "completed",
        startedAt: iso(startsAt), completedAt: iso(endsAt), loggedMinutes: 45,
        summaryDraft: `${spec.preferredName ?? spec.fullName.split(" ")[0]},\n\nThanks for today's session — week ${w}. Keep the commitments simple and protect the morning.\n\nBetter is built daily.\nCorey`,
        summaryApprovedAt: approved, summarySentAt: approved,
      });
    }
    const next = sessionSlot(spec.sessionSlot.k, `${String(sh).padStart(2, "0")}:${String(sm).padStart(2, "0")}`);
    db.appointments.push({ id: uid(), mentorId: DEMO_IDS.mentor, clientId: spec.id, kind: "mentorship", startsAt: iso(next), endsAt: iso(new Date(next.getTime() + 45 * 60_000)), status: "scheduled", meetingUrl: "https://meet.google.com/demo-builtdaily" });

    // ---------------- Notes ----------------
    const lastSessionDay = addDays(start, Math.max(0, weekNow - 2) * 7 + 2);
    db.notes.push(
      { id: uid(), clientId: spec.id, authorId: DEMO_IDS.mentor, visibility: "client", body: `Great work this week. Keep protecting the morning routine — it is driving everything else. Focus for next week: ${spec.primaryGoals[0]}.`, createdAt: at(lastSessionDay, "15:00", mentorTz) },
      { id: uid(), clientId: spec.id, authorId: DEMO_IDS.mentor, visibility: "private", body: `Private: responds well to direct, specific feedback. Revisit "${spec.primaryGoals[1]}" — commitment may be too ambitious for current schedule.`, createdAt: at(lastSessionDay, "15:05", mentorTz) },
    );

    // ---------------- Messages ----------------
    db.messages.push({ id: uid(), clientId: spec.id, senderId: DEMO_IDS.mentor, body: `Morning, ${spec.preferredName ?? spec.fullName.split(" ")[0]}. One thing today: ${spec.primaryGoals[0].toLowerCase()}.`, createdAt: at(addDays(today, -2), "07:40", mentorTz), readAt: at(addDays(today, -2), "08:05", tz) });
    if (spec.id === DEMO_IDS.marcus) {
      db.messages.push({ id: uid(), clientId: spec.id, senderId: spec.id, body: "Ops lead started today. Can we spend 10 minutes on how to hand off the schedule?", createdAt: iso(new Date(now.getTime() - 3 * 3_600_000)), readAt: null });
    }
    if (spec.id === DEMO_IDS.danielle) {
      db.messages.push(
        { id: uid(), clientId: spec.id, senderId: spec.id, body: "Heads up — traveling Tue–Wed this week.", createdAt: at(yesterday, "21:20", tz), readAt: null },
        { id: uid(), clientId: spec.id, senderId: spec.id, body: "Can we adjust the training days around it?", createdAt: at(yesterday, "21:22", tz), readAt: null },
      );
    }

    // ---------------- Goals ----------------
    const goalDefs: [Goal["pillar"], string, string, number][] = [
      ["purpose", spec.primaryGoals[0]!, spec.isBusinessOwner ? "business" : "career", Math.min(95, Math.round(spec.dayIndex * 1.6))],
      ["body", spec.primaryGoals[1]!, "fitness", Math.min(95, Math.round(spec.dayIndex * 1.3 * spec.recentRate))],
      ["mind", spec.primaryGoals[2]!, "personal", Math.min(95, Math.round(spec.dayIndex * 1.1))],
    ];
    goalDefs.forEach(([pillar, title, category, progress], i) => {
      db.goals.push({
        id: uid(), clientId: spec.id, pillar, category, title,
        why: i === 0 ? "More time with family without the business suffering." : null,
        measurableOutcome: i === 0 ? "Measured weekly in the session." : null,
        targetDate: end, progressPct: progress, status: "active", isPrimary: i === 0,
        milestones: [
          { id: uid(), title: "Define what done looks like", dueDate: addDays(start, 7), completedAt: at(addDays(start, 6), "18:00", tz) },
          { id: uid(), title: "First full week of consistency", dueDate: addDays(start, 21), completedAt: spec.dayIndex > 21 ? at(addDays(start, 20), "18:00", tz) : null },
          { id: uid(), title: "Midpoint review with mentor", dueDate: addDays(start, 28), completedAt: spec.dayIndex > 28 ? at(addDays(start, 28), "18:00", tz) : null },
          { id: uid(), title: "Lock in the 90-day plan", dueDate: addDays(start, 55), completedAt: null },
        ],
      });
    });

    // Progress update from the client and feedback from the mentor on the primary goal.
    const primary = db.goals[db.goals.length - 3];
    if (spec.dayIndex >= 10) {
      primary.updates = [
        { id: uid(), goalId: primary.id, authorId: spec.id, kind: "progress", body: BIG_THREE_PROGRESS[spec.id] ?? "Steady week — moved this forward.", progressPct: primary.progressPct, createdAt: at(addDays(today, -4), "19:30", tz) },
        { id: uid(), goalId: primary.id, authorId: DEMO_IDS.mentor, kind: "feedback", body: "Good momentum. Pick the one bottleneck to remove this week.", progressPct: null, createdAt: at(addDays(today, -3), "07:45", tz) },
      ];
    }

    // This week's Big Three.
    if (spec.dayIndex >= 7) {
      const items = BIG_THREE[spec.id] ?? [];
      const doneCount = Math.min(items.length, Math.max(0, weekdayOf(today) === 0 ? 2 : weekdayOf(today) - 2));
      db.bigThree.push({ clientId: spec.id, weekStart: startOfWeek(today), items: items.map((text, i) => ({ text, done: i < doneCount && spec.recentRate > 0.6 })) });
    }

    // ---------------- Payments ----------------
    const discoveryPaid = at(addDays(start, -10), "10:00", tz);
    db.payments.push({ id: uid(), clientId: spec.id, description: "Discovery session", amountCents: 7500, status: "succeeded", dueDate: addDays(start, -10), paidAt: discoveryPaid, installmentNumber: null, installmentsTotal: null, productKind: "discovery_session" });
    if (spec.paymentPlan === "full") {
      const credit = spec.id === DEMO_IDS.priya;
      db.payments.push({ id: uid(), clientId: spec.id, description: credit ? "Mentorship — paid in full (discovery credit applied)" : "Mentorship — paid in full", amountCents: credit ? 192500 : 200000, status: "succeeded", dueDate: start, paidAt: at(addDays(start, -1), "12:00", tz), installmentNumber: 1, installmentsTotal: 1, productKind: "mentorship" });
    } else if (spec.paymentPlan === "two") {
      db.payments.push(
        { id: uid(), clientId: spec.id, description: "Mentorship — payment 1 of 2", amountCents: 105000, status: "succeeded", dueDate: start, paidAt: at(addDays(start, -1), "12:00", tz), installmentNumber: 1, installmentsTotal: 2, productKind: "mentorship" },
        { id: uid(), clientId: spec.id, description: "Mentorship — payment 2 of 2", amountCents: 105000, status: "scheduled", dueDate: addDays(start, 28), paidAt: null, installmentNumber: 2, installmentsTotal: 2, productKind: "mentorship" },
      );
    } else {
      for (let n = 1; n <= 8; n++) {
        const due = addDays(start, (n - 1) * 7);
        const isPast = due <= today;
        const failed = spec.id === DEMO_IDS.tom && n === 8 && isPast;
        db.payments.push({
          id: uid(), clientId: spec.id, description: `Mentorship — weekly payment ${n} of 8`, amountCents: 27500,
          status: failed ? "failed" : isPast ? "succeeded" : "scheduled",
          dueDate: due, paidAt: isPast && !failed ? at(due, "09:00", tz) : null, installmentNumber: n, installmentsTotal: 8, productKind: "mentorship",
        });
      }
    }
  }

  // ---------------- New enrollee, mid-onboarding ----------------
  {
    const tz = "America/Denver";
    const today = toDateKey(now, tz);
    let start = addDays(today, 1);
    while (weekdayOf(start) !== 1) start = addDays(start, 1); // next Monday
    db.profiles.push({ id: DEMO_IDS.alex, email: `alex@${DEMO_EMAIL_DOMAIN}`, fullName: "Alex Morgan", preferredName: null, timezone: tz, avatarUrl: null, roles: ["client"] });
    db.clientProfiles.push({
      clientId: DEMO_IDS.alex, status: "on_track", occupation: null, isBusinessOwner: null, primaryGoals: [],
      faithCommitmentsEnabled: false, nutritionFeaturesEnabled: true, weightFeaturesEnabled: true, aiProcessingEnabled: false,
    });
    db.assignments.push({ mentorId: DEMO_IDS.mentor, clientId: DEMO_IDS.alex });
    const alexEnrollment = uid();
    db.enrollments.push({ id: alexEnrollment, clientId: DEMO_IDS.alex, mentorId: DEMO_IDS.mentor, programName: "Eight-Week Private Mentorship", startDate: start, endDate: addDays(start, 56), status: "active", durationWeeks: 8 });
    for (const w of DEFAULT_PROGRAM_WEEKS) db.enrollmentWeeks.push({ enrollmentId: alexEnrollment, clientId: DEMO_IDS.alex, week: { ...structuredClone(w), mentorNotes: null } });
    const paidAt = iso(new Date(now.getTime() - 2 * 3_600_000));
    db.payments.push(
      { id: uid(), clientId: DEMO_IDS.alex, description: "Discovery session", amountCents: 7500, status: "succeeded", dueDate: addDays(today, -6), paidAt: at(addDays(today, -6), "10:00", tz), installmentNumber: null, installmentsTotal: null, productKind: "discovery_session" },
      { id: uid(), clientId: DEMO_IDS.alex, description: "Mentorship — paid in full (discovery credit applied)", amountCents: 192500, status: "succeeded", dueDate: today, paidAt, installmentNumber: 1, installmentsTotal: 1, productKind: "mentorship" },
    );
    db.onboarding.push({ clientId: DEMO_IDS.alex, steps: { account: paidAt }, responses: {}, completedAt: null, createdAt: paidAt });
  }

  // ---------------- Mentor tasks ----------------
  db.mentorTasks.push(
    { id: uid(), mentorId: DEMO_IDS.mentor, clientId: DEMO_IDS.marcus, title: "Walk Marcus through the schedule hand-off plan", notes: "He asked for 10 minutes on delegation. Bring the hand-off checklist.", priority: "medium", showInPriorities: true, dueDate: mentorToday, completedAt: null, createdAt: iso(new Date(now.getTime() - 26 * 3_600_000)) },
    { id: uid(), mentorId: DEMO_IDS.mentor, clientId: DEMO_IDS.tom, title: "Draft Tom's renewal options", notes: null, priority: "medium", showInPriorities: false, dueDate: addDays(mentorToday, 2), completedAt: null, createdAt: iso(new Date(now.getTime() - 50 * 3_600_000)) },
    { id: uid(), mentorId: DEMO_IDS.mentor, clientId: null, title: "Update week-four reflection prompts", notes: null, priority: "low", showInPriorities: false, dueDate: addDays(mentorToday, 4), completedAt: null, createdAt: iso(new Date(now.getTime() - 72 * 3_600_000)) },
  );

  // ---------- group chat (fictional) ----------
  const ago = (min: number) => iso(new Date(now.getTime() - min * 60_000));
  const crew: [string, string][] = [
    [DEMO_IDS.mentor, "Corey M."], [DEMO_IDS.marcus, "Marcus R."], [DEMO_IDS.danielle, "Danielle O."],
    [DEMO_IDS.james, "James W."], [DEMO_IDS.priya, "Priya N."], [DEMO_IDS.tom, "Tom B."],
  ];
  for (const [userId, displayName] of crew) {
    db.community.members.push({ userId, displayName, guidelinesVersion: "2026-12-v1", joinedAt: ago(60 * 24 * 30), lastReadAt: ago(60 * 20), mutedUntil: null, removedAt: null });
  }
  const chat: [string, number, string][] = [
    [DEMO_IDS.mentor, 60 * 26, "Morning, everyone. One question for today: what's the one thing that makes tomorrow easier if you do it tonight?"],
    [DEMO_IDS.tom, 60 * 25 + 50, "Laying out gym clothes and prepping lunch. Takes 10 minutes, saves my whole morning."],
    [DEMO_IDS.danielle, 60 * 25 + 40, "Writing tomorrow's top 3 before I close the laptop. Game changer for me."],
    [DEMO_IDS.priya, 60 * 25 + 38, "Stealing that one."],
    [DEMO_IDS.marcus, 60 * 22, "Week 6 check: Luis ran the Monday schedule without me for the first time. Felt weird. Felt great."],
    [DEMO_IDS.mentor, 60 * 21 + 55, "That's the whole point. Building the business so it doesn't need you for every call. Proud of you."],
    [DEMO_IDS.james, 60 * 5, "Honest moment: rough week. Missed most of my call blocks."],
    [DEMO_IDS.james, 60 * 5 - 1, "Back at it tomorrow, 8am. Saying it here so I actually do it."],
    [DEMO_IDS.tom, 60 * 5 - 10, "We've got you. 8am, then report back 💪"],
    [DEMO_IDS.priya, 60 * 4, "Hit 3 workouts this week for the first time since the kids were born."],
    [DEMO_IDS.danielle, 60 * 3 + 55, "Priya!! That's huge"],
    [DEMO_IDS.marcus, 95, "Anyone have a good audiobook for the truck? Finished Atomic Habits."],
    [DEMO_IDS.tom, 80, "Can't Hurt Me. Not subtle, but it works on 5am drives."],
  ];
  const chatIds: string[] = [];
  for (const [authorId, min, body] of chat) {
    const id = uid();
    chatIds.push(id);
    db.community.messages.push({ id, authorId, body, photoPath: null, photoWidth: null, photoHeight: null, createdAt: ago(min) });
  }
  const react = (msgIdx: number, userId: string, kind: DemoDatabase["community"]["reactions"][number]["kind"]) => db.community.reactions.push({ messageId: chatIds[msgIdx], userId, kind });
  react(2, DEMO_IDS.priya, "thumbs_up"); react(2, DEMO_IDS.marcus, "thumbs_up");
  react(4, DEMO_IDS.mentor, "fire"); react(4, DEMO_IDS.danielle, "heart"); react(4, DEMO_IDS.tom, "muscle");
  react(7, DEMO_IDS.mentor, "muscle"); react(7, DEMO_IDS.priya, "heart");
  react(9, DEMO_IDS.danielle, "emphasis"); react(9, DEMO_IDS.mentor, "fire"); react(9, DEMO_IDS.marcus, "heart"); react(9, DEMO_IDS.james, "muscle");

  seedLeads(db, now, mentorToday);
  return db;
}

/** Fictional prospects across the pipeline so the CRM board isn't empty in demo mode. */
function seedLeads(db: DemoDatabase, now: Date, today: DateKey) {
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
  const specs: { id: string; name: string; stage: string; occupation: string; owner: boolean; source: string; goals: string; value: number; followUp: number | null; age: number; steps: string[]; activities: [string, string, number][] }[] = [
    { id: "a1", name: "Ryan Caldwell", stage: "new_lead", occupation: "Roofing company owner", owner: true, source: "Website contact form", goals: "Get back in shape and stop working 70-hour weeks.", value: 80000, followUp: 0, age: 1, steps: [], activities: [["note", "Asked about the 8-week program on the contact form.", 1]] },
    { id: "a2", name: "Sofia Mendes", stage: "new_lead", occupation: "Nurse manager", owner: false, source: "Instagram", goals: "Consistency with training around shift work.", value: 80000, followUp: 1, age: 2, steps: [], activities: [] },
    { id: "a3", name: "Derek Hale", stage: "contacted", occupation: "Commercial real estate broker", owner: false, source: "Referral: Marcus Reid", goals: "Discipline and a calmer morning routine.", value: 80000, followUp: -1, age: 6, steps: ["contacted"], activities: [["call", "Left a voicemail, then a 10-minute intro call. Interested after the holidays.", 4]] },
    { id: "a4", name: "Hannah Brooks", stage: "mentorship_offered", occupation: "Bakery owner", owner: true, source: "Referral: Danielle", goals: "Build a business that runs without her for one day a week.", value: 84000, followUp: 2, age: 12, steps: ["contacted", "mentorship_offered"], activities: [["email", "Sent program details and the payment options.", 3]] },
    { id: "a5", name: "Chris Navarro", stage: "payment_pending", occupation: "Software sales director", owner: false, source: "LinkedIn", goals: "Lose 20 lb and lead his team better.", value: 88000, followUp: 0, age: 9, steps: ["contacted", "mentorship_offered", "payment_pending"], activities: [["sms", "Said he'll enroll on payday (weekly plan).", 1]] },
    { id: "a6", name: "Jordan Pike", stage: "follow_up_required", occupation: "Electrician", owner: true, source: "Website contact form", goals: "Structure while scaling from 2 to 5 employees.", value: 80000, followUp: -3, age: 20, steps: ["contacted"], activities: [["call", "Wants to start in February. Follow up mid-January.", 15]] },
    { id: "a7", name: "Lena Ortiz", stage: "not_moving_forward", occupation: "Teacher", owner: false, source: "Instagram", goals: "Fitness routine.", value: 80000, followUp: null, age: 30, steps: ["contacted"], activities: [["note", "Budget isn't there right now. Revisit in spring.", 25]] },
  ];
  specs.forEach((s, i) => {
    const id = `00000000-0000-4000-8000-0000000003${String(i + 1).padStart(2, "0")}`;
    db.leads.push({
      id, ownerId: DEMO_IDS.mentor, fullName: s.name, email: `${s.name.split(" ")[0]!.toLowerCase()}@${DEMO_EMAIL_DOMAIN}`, phone: null,
      occupation: s.occupation, isBusinessOwner: s.owner, referralSource: s.source, primaryGoals: s.goals, notes: null,
      stage: s.stage, stagePosition: i, discoverySessionAt: null, estimatedValueCents: s.value,
      nextFollowUpOn: s.followUp === null ? null : addDays(today, s.followUp), convertedClientId: null,
      createdAt: ago(s.age), updatedAt: ago(Math.max(0, s.age - 1)),
    });
    let from = "new_lead";
    s.steps.forEach((to, k) => {
      db.leadActivities.push({ id: `${id}-s${k}`, leadId: id, actorId: DEMO_IDS.mentor, kind: "stage_change", summary: stageChangeSummary(from, to), occurredAt: ago(s.age - k - 1) });
      from = to;
    });
    s.activities.forEach(([kind, summary, days], k) => {
      db.leadActivities.push({ id: `${id}-a${k}`, leadId: id, actorId: DEMO_IDS.mentor, kind: kind as LeadActivity["kind"], summary, occurredAt: ago(days) });
    });
  });
}

export const DEMO_PROGRAM_WEEKS = DEFAULT_PROGRAM_WEEKS;

/** Accounts shown on the demo sign-in screen. */
export const DEMO_ACCOUNTS = [
  { id: DEMO_IDS.mentor, name: "Corey Mason", role: "Founder · Super administrator & mentor" },
  { id: DEMO_IDS.marcus, name: "Marcus Reed", role: "Client · Week 6" },
  { id: DEMO_IDS.danielle, name: "Danielle Ortiz", role: "Client · Week 3" },
  { id: DEMO_IDS.james, name: "James Whitaker", role: "Client · Week 2" },
  { id: DEMO_IDS.priya, name: "Priya Nair", role: "Client · Week 4" },
  { id: DEMO_IDS.tom, name: "Tom Becker", role: "Client · Week 8" },
  { id: DEMO_IDS.alex, name: "Alex Morgan", role: "New client · Onboarding" },
];
