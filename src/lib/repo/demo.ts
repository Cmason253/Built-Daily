import "server-only";
import { generateDemoDatabase, type DemoDatabase } from "../demo/seed";
import { weekDiffers } from "../domain/program";
import { DEFAULT_MENTOR_SETTINGS, type ClientDataSet } from "../domain/types";
import { getNow } from "../config/env";
import { hasConsent } from "../domain/agreements";
import { assessmentSchedule } from "../domain/assessments";
import { ONBOARDING_STEP_KEYS, type BookingWindow } from "../domain/onboarding";
import { RepoUserError, type Repository } from "./types";

/**
 * In-memory repository for demo mode. State lives on globalThis so it survives
 * dev-server module reloads; it resets when the server process restarts.
 */
const g = globalThis as unknown as { __builtDailyDemoDb?: DemoDatabase };

export function demoDb(): DemoDatabase {
  if (!g.__builtDailyDemoDb) g.__builtDailyDemoDb = generateDemoDatabase(getNow());
  return g.__builtDailyDemoDb;
}

/** Test helper: reset the demo database. */
export function resetDemoDb(now = getNow()) {
  g.__builtDailyDemoDb = generateDemoDatabase(now);
}

let idCounter = 0;
const newId = () => `00000000-0000-4000-9000-${(++idCounter).toString(16).padStart(12, "0")}`;
const clone = <T,>(v: T): T => structuredClone(v);

export const demoRepository: Repository = {
  async getProfile(userId) {
    return clone(demoDb().profiles.find((p) => p.id === userId) ?? null);
  },
  async listClientIdsForMentor(mentorId) {
    const db = demoDb();
    return db.assignments.filter((a) => a.mentorId === mentorId && !db.profiles.find((p) => p.id === a.clientId)?.deactivatedAt).map((a) => a.clientId);
  },
  async listAllClientIds() {
    const db = demoDb();
    return db.clientProfiles.filter((c) => !db.profiles.find((p) => p.id === c.clientId)?.deactivatedAt).map((c) => c.clientId);
  },
  async getMentorIdForClient(clientId) {
    return demoDb().assignments.find((a) => a.clientId === clientId)?.mentorId ?? null;
  },
  async getMentorSettings(mentorId) {
    return clone(demoDb().mentorSettings.find((s) => s.mentorId === mentorId) ?? { mentorId, ...DEFAULT_MENTOR_SETTINGS });
  },
  async saveMentorSettings(settings) {
    const db = demoDb();
    db.mentorSettings = db.mentorSettings.filter((s) => s.mentorId !== settings.mentorId);
    db.mentorSettings.push(clone(settings));
  },
  async loadClients(clientIds, opts) {
    const db = demoDb();
    const out: ClientDataSet[] = [];
    for (const id of clientIds) {
      const profile = db.profiles.find((p) => p.id === id);
      const clientProfile = db.clientProfiles.find((c) => c.clientId === id);
      if (!profile || !clientProfile) continue;
      const by = <T extends { clientId: string | null }>(rows: T[]) => rows.filter((r) => r.clientId === id);
      out.push(
        clone({
          profile,
          clientProfile,
          mentorId: db.assignments.find((a) => a.clientId === id)?.mentorId ?? null,
          enrollment: db.enrollments.find((e) => e.clientId === id && (e.status === "active" || e.status === "paused")) ?? null,
          programWeeks: (() => {
            const enrollment = db.enrollments.find((e) => e.clientId === id && (e.status === "active" || e.status === "paused"));
            const template = db.templates[0]!.weeks;
            const own = db.enrollmentWeeks.filter((w) => w.enrollmentId === enrollment?.id).map((w) => w.week);
            return template.map((t) => {
              const w = own.find((x) => x.weekNumber === t.weekNumber);
              if (!w) return { ...t, mentorNotes: null, customized: false };
              const { mentorNotes, ...rest } = w;
              return { ...rest, customized: weekDiffers(w, t), ...(opts.includePrivateNotes ? { mentorNotes: mentorNotes ?? null } : {}) };
            });
          })(),
          habits: by(db.habits),
          completions: by(db.completions),
          restDays: by(db.restDays),
          checkins: by(db.checkins),
          assessments: by(db.assessments),
          goals: by(db.goals),
          appointments: by(db.appointments),
          notes: by(db.notes).filter((n) => opts.includePrivateNotes || n.visibility === "client"),
          sessions: opts.includePrivateNotes ? by(db.sessions) : undefined,
          messages: by(db.messages),
          bigThree: by(db.bigThree).map(({ weekStart, items }) => ({ weekStart, items })),
          workouts: by(db.workouts),
          lifestyle: by(db.lifestyle),
          payments: opts.includePayments ? by(db.payments) : undefined,
          onboarding: db.onboarding.find((o) => o.clientId === id) ?? null,
          consents: db.consents.filter((c) => c.userId === id),
          weekItemCompletions: db.weekItemCompletions.filter((c) => c.clientId === id).map(({ itemId, weekNumber, completedAt }) => ({ itemId, weekNumber, completedAt })),
        }),
      );
    }
    return out;
  },
  async listMentorTasks(mentorId) {
    return clone(demoDb().mentorTasks.filter((t) => t.mentorId === mentorId));
  },
  async listPriorityActions(mentorId) {
    return clone(demoDb().priorityActions.filter((a) => a.mentorId === mentorId));
  },
  async getHabit(habitId) {
    return clone(demoDb().habits.find((h) => h.id === habitId) ?? null);
  },
  async getCheckin(checkinId) {
    return clone(demoDb().checkins.find((c) => c.id === checkinId) ?? null);
  },
  async getMentorTask(taskId) {
    return clone(demoDb().mentorTasks.find((t) => t.id === taskId) ?? null);
  },

  async createHabit(input) {
    const db = demoDb();
    const id = newId();
    const sortOrder = Math.max(0, ...db.habits.filter((h) => h.clientId === input.clientId).map((h) => h.sortOrder)) + 1;
    const { createdBy: _createdBy, ...fields } = input;
    void _createdBy;
    db.habits.push({ id, ...fields, isActive: true, sortOrder });
    return id;
  },
  async updateHabit(habitId, fields, schedules) {
    const h = demoDb().habits.find((x) => x.id === habitId);
    if (!h) return;
    const { isActive, ...rest } = fields;
    Object.assign(h, rest, isActive === undefined ? {} : { isActive });
    if (schedules) {
      const current = schedules[schedules.length - 1];
      Object.assign(h, { schedules: clone(schedules), daysOfWeek: current.daysOfWeek, oneTimeDate: current.oneTimeDate });
    }
  },
  async adjustMyCommitment(clientId, habitId, i) {
    const h = demoDb().habits.find((x) => x.id === habitId);
    if (!h || h.clientId !== clientId || !h.isActive) throw new Error("not found");
    if (i.setSchedule) {
      const moved = (i.scheduledTime ?? null) !== (h.scheduledTime ?? null) || (i.dayBlock ?? null) !== (h.dayBlock ?? null);
      if (moved && !h.clientCanAdjust) throw new RepoUserError("Your mentor sets the time for this one.");
      Object.assign(h, { scheduledTime: i.scheduledTime, dayBlock: i.dayBlock ?? null });
    }
    h.reminderTime = i.reminderTime;
  },
  async setRestDay({ clientId, date, on }) {
    const db = demoDb();
    db.restDays = db.restDays.filter((r) => !(r.clientId === clientId && r.date === date));
    if (on) db.restDays.push({ clientId, date });
  },

  async getGoal(goalId) {
    return clone(demoDb().goals.find((g) => g.id === goalId) ?? null);
  },
  async createGoal({ clientId, createdBy: _by, ...fields }) {
    void _by;
    const db = demoDb();
    const id = newId();
    if (fields.isPrimary) db.goals.filter((g) => g.clientId === clientId).forEach((g) => (g.isPrimary = false));
    db.goals.push({ id, clientId, ...fields, milestones: [], updates: [] });
    return id;
  },
  async updateGoal(goalId, fields) {
    const db = demoDb();
    const g = db.goals.find((x) => x.id === goalId);
    if (!g) return;
    if (fields.isPrimary) db.goals.filter((x) => x.clientId === g.clientId).forEach((x) => (x.isPrimary = false));
    Object.assign(g, Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)));
  },
  async addMilestone({ goalId, title, dueDate }) {
    demoDb().goals.find((g) => g.id === goalId)?.milestones.push({ id: newId(), title, dueDate, completedAt: null });
  },
  async setMilestoneCompleted(milestoneId, completed) {
    for (const g of demoDb().goals) {
      const m = g.milestones.find((x) => x.id === milestoneId);
      if (m) m.completedAt = completed ? getNow().toISOString() : null;
    }
  },
  async deleteMilestone(milestoneId) {
    for (const g of demoDb().goals) g.milestones = g.milestones.filter((m) => m.id !== milestoneId);
  },
  async addGoalUpdate({ clientId: _c, ...u }) {
    void _c;
    const g = demoDb().goals.find((x) => x.id === u.goalId);
    if (!g) return;
    (g.updates ??= []).push({ id: newId(), ...u, createdAt: getNow().toISOString() });
    if (u.progressPct !== null) g.progressPct = u.progressPct;
  },
  async saveBigThree({ clientId, weekStart, items }) {
    const db = demoDb();
    db.bigThree = db.bigThree.filter((b) => !(b.clientId === clientId && b.weekStart === weekStart));
    db.bigThree.push({ clientId, weekStart, items: clone(items) });
  },

  async upsertCompletion(input) {
    const db = demoDb();
    const now = getNow().toISOString();
    const existing = db.completions.find((c) => c.habitId === input.habitId && c.date === input.date);
    if (existing) {
      Object.assign(existing, { status: input.status, valueNumeric: input.valueNumeric, textResponse: input.textResponse, clientNote: input.clientNote, updatedAt: now });
    } else {
      db.completions.push({ id: newId(), habitId: input.habitId, clientId: input.clientId, date: input.date, status: input.status, valueNumeric: input.valueNumeric, textResponse: input.textResponse, clientNote: input.clientNote, updatedAt: now });
    }
  },
  async deleteCompletion(habitId, date) {
    const db = demoDb();
    db.completions = db.completions.filter((c) => !(c.habitId === habitId && c.date === date));
  },
  async upsertCheckin(input) {
    const db = demoDb();
    const now = getNow().toISOString();
    const existing = db.checkins.find((c) => c.clientId === input.clientId && c.date === input.date);
    if (existing) Object.assign(existing, input, { submittedAt: now });
    else db.checkins.push({ id: newId(), ...input, mentorAcknowledgedAt: null, submittedAt: now });
  },
  async acknowledgeCheckin(checkinId) {
    const c = demoDb().checkins.find((x) => x.id === checkinId);
    if (c) c.mentorAcknowledgedAt = getNow().toISOString();
  },
  async upsertPriorityAction(input) {
    const db = demoDb();
    const now = getNow().toISOString();
    const existing = db.priorityActions.find((a) => a.mentorId === input.mentorId && a.priorityKey === input.priorityKey);
    if (existing) {
      existing.status = input.status;
      existing.snoozedUntil = input.snoozedUntil;
      if (input.levelOverride !== undefined) existing.levelOverride = input.levelOverride;
      existing.updatedAt = now;
    } else {
      db.priorityActions.push({ mentorId: input.mentorId, clientId: input.clientId, priorityKey: input.priorityKey, status: input.status, snoozedUntil: input.snoozedUntil, levelOverride: input.levelOverride ?? null, updatedAt: now });
    }
  },
  async updateClientStatus(clientId, status) {
    const c = demoDb().clientProfiles.find((x) => x.clientId === clientId);
    if (c) c.status = status;
  },
  async insertNote(input) {
    demoDb().notes.push({ id: newId(), ...input, sessionId: input.sessionId ?? null, createdAt: getNow().toISOString() });
  },
  async getSession(sessionId) {
    return clone(demoDb().sessions.find((x) => x.id === sessionId) ?? null);
  },
  async ensureSession({ clientId, mentorId, appointmentId, weekNumber }) {
    const db = demoDb();
    const existing = appointmentId ? db.sessions.find((x) => x.appointmentId === appointmentId) : undefined;
    if (existing) return clone(existing);
    const created = { id: newId(), clientId, mentorId, appointmentId, weekNumber, status: "scheduled" as const, startedAt: null, completedAt: null, loggedMinutes: null, summaryDraft: null, summaryApprovedAt: null, summarySentAt: null };
    db.sessions.push(created);
    return clone(created);
  },
  async updateSession(sessionId, patch) {
    const x = demoDb().sessions.find((y) => y.id === sessionId);
    if (x) Object.assign(x, patch);
  },
  async setAppointmentStatus(appointmentId, status) {
    const a = demoDb().appointments.find((y) => y.id === appointmentId);
    if (a) a.status = status;
  },
  async insertMentorTask(input) {
    demoDb().mentorTasks.push({ id: newId(), ...input, completedAt: null, createdAt: getNow().toISOString() });
  },
  async setMentorTaskCompleted(taskId, completed) {
    const t = demoDb().mentorTasks.find((x) => x.id === taskId);
    if (t) t.completedAt = completed ? getNow().toISOString() : null;
  },
  async markMessagesRead(clientId, from) {
    const now = getNow().toISOString();
    for (const m of demoDb().messages) {
      if (m.clientId !== clientId || m.readAt) continue;
      if ((from === "client") === (m.senderId === clientId)) m.readAt = now;
    }
  },
  async sendMessage(input) {
    const now = getNow().toISOString();
    // read_at tracks the recipient reading the message.
    demoDb().messages.push({ id: newId(), clientId: input.clientId, senderId: input.senderId, body: input.body, createdAt: now, readAt: null });
  },
  async messageSummaries(clientIds) {
    return clientIds.map((clientId) => {
      const mine = demoDb().messages.filter((m) => m.clientId === clientId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const last = mine.at(-1);
      return {
        clientId,
        unreadFromClient: mine.filter((m) => m.senderId === clientId && !m.readAt).length,
        last: last ? { body: last.body, senderId: last.senderId, createdAt: last.createdAt } : null,
      };
    });
  },
  async getTemplate() {
    return clone(demoDb().templates[0]!);
  },
  async saveTemplateWeek(templateId, week) {
    const t = demoDb().templates.find((x) => x.id === templateId);
    if (!t) return;
    const { mentorNotes: _n, customized: _c, ...clean } = week;
    void _n; void _c;
    t.weeks = t.weeks.map((w) => (w.weekNumber === week.weekNumber ? clone(clean) : w));
  },
  async saveEnrollmentWeek({ enrollmentId, clientId, week }) {
    const db = demoDb();
    const { customized: _c, ...clean } = week;
    void _c;
    const row = db.enrollmentWeeks.find((w) => w.enrollmentId === enrollmentId && w.week.weekNumber === week.weekNumber);
    if (row) row.week = clone(clean);
    else db.enrollmentWeeks.push({ enrollmentId, clientId, week: clone(clean) });
  },
  async setWeekItemCompleted({ clientId, enrollmentId, weekNumber, itemId, done }) {
    const db = demoDb();
    db.weekItemCompletions = db.weekItemCompletions.filter((c) => !(c.enrollmentId === enrollmentId && c.itemId === itemId));
    if (done) db.weekItemCompletions.push({ clientId, enrollmentId, itemId, weekNumber, completedAt: getNow().toISOString() });
  },
  async getAssessment(assessmentId) {
    return clone(demoDb().assessments.find((a) => a.id === assessmentId) ?? null);
  },
  async submitAssessment(assessmentId, scores) {
    const a = demoDb().assessments.find((x) => x.id === assessmentId);
    if (!a) return;
    if (a.completedAt) throw new RepoUserError("This self-assessment has already been submitted.");
    a.scores = { ...scores };
    a.completedAt = getNow().toISOString();
  },
  async getOnboarding(clientId) {
    return clone(demoDb().onboarding.find((o) => o.clientId === clientId) ?? null);
  },
  async saveOnboardingStep(clientId, step, responses) {
    const o = demoDb().onboarding.find((x) => x.clientId === clientId);
    if (!o || o.completedAt) throw new RepoUserError("Onboarding is already complete.");
    o.steps[step] ??= getNow().toISOString();
    if (responses) o.responses = { ...o.responses, ...clone(responses) };
  },
  async updateIntake(clientId, responses) {
    const db = demoDb();
    let o = db.onboarding.find((x) => x.clientId === clientId);
    if (!o) {
      o = { clientId, steps: {}, responses: {}, completedAt: getNow().toISOString(), createdAt: getNow().toISOString() };
      db.onboarding.push(o);
    }
    o.responses = { ...o.responses, ...clone(responses) };
  },
  async completeOnboarding(clientId) {
    const db = demoDb();
    const o = db.onboarding.find((x) => x.clientId === clientId);
    if (!o) throw new RepoUserError("No onboarding in progress.");
    if (o.completedAt) return;
    if (ONBOARDING_STEP_KEYS.filter((k) => k !== "program").some((k) => !o.steps[k])) throw new RepoUserError("Finish every step first.");
    const consents = db.consents.filter((c) => c.userId === clientId);
    if (!(["coaching_agreement", "privacy_policy", "coaching_scope", "communication_boundaries"] as const).every((t) => hasConsent(consents, t))) {
      throw new RepoUserError("The required agreements have not been accepted.");
    }
    const now = getNow();
    o.steps.program = now.toISOString();
    o.completedAt = now.toISOString();
    // Mirrors the schedule_assessments_on_onboarding trigger.
    const enrollment = db.enrollments.find((e) => e.clientId === clientId && (e.status === "active" || e.status === "paused"));
    if (enrollment) {
      for (const s of assessmentSchedule(enrollment.startDate)) {
        if (!db.assessments.some((a) => a.clientId === clientId && a.kind === s.kind)) {
          db.assessments.push({ id: newId(), clientId, kind: s.kind, dueDate: s.dueDate, completedAt: null, scores: {} });
        }
      }
    }
    const mentorId = db.assignments.find((a) => a.clientId === clientId)?.mentorId;
    const p = db.profiles.find((x) => x.id === clientId);
    if (mentorId && p) {
      const tz = db.mentorSettings.find((s) => s.mentorId === mentorId)?.timezone ?? DEFAULT_MENTOR_SETTINGS.timezone;
      db.mentorTasks.push({
        id: newId(), mentorId, clientId, title: `Review ${p.preferredName ?? p.fullName}'s onboarding`,
        notes: "Onboarding complete. Review the intake answers and confirm the first session.",
        priority: "medium", showInPriorities: true, dueDate: now.toLocaleDateString("en-CA", { timeZone: tz }), completedAt: null, createdAt: now.toISOString(),
      });
    }
  },
  async listConsents(userId) {
    return clone(demoDb().consents.filter((c) => c.userId === userId));
  },
  async recordConsent(i) {
    demoDb().consents.push({ id: newId(), userId: i.userId, consentType: i.type, documentVersion: i.version, granted: i.granted, grantedAt: getNow().toISOString(), revokedAt: null, source: i.source });
  },
  async updateClientPreferences(clientId, patch) {
    const cp = demoDb().clientProfiles.find((c) => c.clientId === clientId);
    if (!cp) return;
    if (patch.aiProcessingEnabled && !cp.aiProcessingEnabled && !hasConsent(demoDb().consents.filter((c) => c.userId === clientId), "ai_processing")) {
      throw new RepoUserError("AI processing requires recorded consent.");
    }
    Object.assign(cp, Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)));
  },
  async getBookingContext(clientId, from, to) {
    const db = demoDb();
    const mentorId = db.assignments.find((a) => a.clientId === clientId)?.mentorId;
    if (!mentorId) return { window: null, busy: [] };
    const s = db.mentorSettings.find((x) => x.mentorId === mentorId) ?? { mentorId, ...DEFAULT_MENTOR_SETTINGS };
    const window: BookingWindow = {
      mentorId, timezone: s.timezone, workingDays: s.workingDays, unavailableDays: s.unavailableDays, workdayStart: s.workdayStart,
      workdayEnd: s.workdayEnd, sessionDurationMinutes: s.sessionDurationMinutes, bufferMinutes: s.bufferMinutes,
    };
    const busy = db.appointments
      .filter((a) => a.mentorId === mentorId && a.status === "scheduled" && new Date(a.endsAt) > from && new Date(a.startsAt) < to)
      .map((a) => ({ startsAt: a.startsAt, endsAt: a.endsAt }));
    return { window, busy };
  },
  async bookOnboardingSessions(clientId, starts) {
    // Mirrors public.book_onboarding_sessions(): the caller has already validated the slot against
    // sessionSlots(); here we re-check conflicts so two clients can't take the same time.
    const db = demoDb();
    const o = db.onboarding.find((x) => x.clientId === clientId);
    if (!o || o.completedAt) throw new RepoUserError("Session booking is only available during onboarding.");
    const now = getNow();
    if (db.appointments.some((a) => a.clientId === clientId && a.kind === "mentorship" && a.status === "scheduled" && new Date(a.startsAt) > now)) {
      throw new RepoUserError("Your sessions are already booked.");
    }
    const ctx = await this.getBookingContext(clientId, now, new Date(now.getTime() + 120 * 86_400_000));
    if (!ctx.window) throw new RepoUserError("No mentor assigned yet.");
    const w = ctx.window;
    const dur = w.sessionDurationMinutes * 60_000;
    const buf = w.bufferMinutes * 60_000;
    for (const s of starts) {
      const t = new Date(s).getTime();
      if (ctx.busy.some((b) => t < new Date(b.endsAt).getTime() + buf && t + dur > new Date(b.startsAt).getTime() - buf)) {
        throw new RepoUserError("That time was just taken. Pick another.");
      }
    }
    for (const s of starts) {
      db.appointments.push({ id: newId(), mentorId: w.mentorId, clientId, kind: "mentorship", startsAt: s, endsAt: new Date(new Date(s).getTime() + dur).toISOString(), status: "scheduled", meetingUrl: null });
    }
  },
  async writeAudit(entry) {
    demoDb().auditLogs.push({ ...entry, createdAt: getNow().toISOString() });
  },
};
