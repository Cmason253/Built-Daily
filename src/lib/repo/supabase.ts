import "server-only";
/* eslint-disable @typescript-eslint/no-explicit-any -- rows are mapped explicitly below; generated DB types arrive with `supabase gen types` in Phase 2 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_PROGRAM_WEEKS, weekDiffers } from "../domain/program";
import {
  DEFAULT_MENTOR_SETTINGS,
  type Assessment,
  type ClientDataSet,
  type CoachingSession,
  type Habit,
  type HabitSchedule,
  type MentorSettings,
  type MentorTask,
  type Profile,
  type ProgramWeek,
  type Role,
} from "../domain/types";
import { createSupabaseServerClient } from "../supabase/server";
import type { ConsentRecord } from "../domain/agreements";
import type { ClientOnboarding } from "../domain/onboarding";
import { avatarUrlFor } from "../domain/avatar";
import { RepoUserError, type GoalFields, type HabitFields, type MessageSummary, type Repository } from "./types";

/**
 * Supabase-backed repository. Uses the signed-in user's JWT, so every query is
 * constrained by Row Level Security in addition to the DAL's checks.
 *
 * STATUS: implemented against the migration schema; not yet integration-tested
 * against a live Supabase project (requires credentials — see ROADMAP.md).
 */
function check<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`Database error while loading ${what}`); // never echo row data
  return res.data;
}

/** Array results: a null data set is treated as empty. */
function rows(res: { data: unknown; error: { message: string } | null }, what: string): any[] {
  return (check(res, what) as any[] | null) ?? [];
}

const time = (t: string | null | undefined) => (t ? t.slice(0, 5) : null);

const mapProfile = (p: any, roles: Role[]): Profile => ({
  id: p.id,
  email: p.email,
  fullName: p.full_name,
  preferredName: p.preferred_name,
  timezone: p.timezone,
  avatarUrl: avatarUrlFor(p.id, p.avatar_path),
  roles,
  deactivatedAt: p.deactivated_at ?? null,
});

const mapHabit = (h: any): Habit => {
  const versions = [...(h.habit_schedules ?? [])].sort((a: any, b: any) => (a.effective_from < b.effective_from ? -1 : 1));
  const schedules: HabitSchedule[] = versions.map((v: any) => ({
    from: v.effective_from,
    to: v.effective_to,
    daysOfWeek: v.frequency === "one_time" ? [] : (v.days_of_week ?? [0, 1, 2, 3, 4, 5, 6]),
    oneTimeDate: v.frequency === "one_time" ? v.one_time_date : null,
  }));
  const current = schedules[schedules.length - 1];

  return {
    id: h.id,
    clientId: h.client_id,
    title: h.title,
    description: h.description,
    pillar: h.pillar,
    completionType: h.completion_type,
    targetValue: h.target_value === null ? null : Number(h.target_value),
    targetUnit: h.target_unit,
    isWorkout: h.is_workout,
    startDate: h.start_date,
    endDate: h.end_date,
    daysOfWeek: current?.daysOfWeek ?? [],
    oneTimeDate: current?.oneTimeDate ?? null,
    schedules,
    isActive: h.is_active,
    sortOrder: h.sort_order,
    scheduledTime: time(h.scheduled_time),
    dayBlock: h.day_block ?? null,
    reminderTime: time(h.reminder_time),
    clientCanAdjust: !!h.client_can_adjust,
  };
};

const mapSession = (r: any): CoachingSession => ({
  id: r.id, clientId: r.client_id, mentorId: r.mentor_id, appointmentId: r.appointment_id, weekNumber: r.week_number, status: r.status,
  startedAt: r.started_at, completedAt: r.completed_at, loggedMinutes: r.logged_minutes, summaryDraft: r.summary_draft,
  summaryApprovedAt: r.summary_approved_at, summarySentAt: r.summary_sent_at,
});

const habitRow = (f: HabitFields) => ({
  title: f.title, description: f.description, pillar: f.pillar, completion_type: f.completionType, target_value: f.targetValue,
  target_unit: f.targetUnit, is_workout: f.isWorkout, end_date: f.endDate,
  ...(f.isActive === undefined ? {} : { is_active: f.isActive }),
  ...(f.scheduledTime === undefined ? {} : { scheduled_time: f.scheduledTime }),
  ...(f.dayBlock === undefined ? {} : { day_block: f.dayBlock }),
  ...(f.reminderTime === undefined ? {} : { reminder_time: f.reminderTime }),
  ...(f.clientCanAdjust === undefined ? {} : { client_can_adjust: f.clientCanAdjust }),
});
const goalRow = (f: Partial<GoalFields>) => {
  const map: Record<string, unknown> = {
    pillar: f.pillar, category: f.category, title: f.title, why: f.why, measurable_outcome: f.measurableOutcome, target_date: f.targetDate,
    progress_pct: f.progressPct, status: f.status, is_primary: f.isPrimary,
  };
  return Object.fromEntries(Object.entries(map).filter(([, v]) => v !== undefined));
};
const scheduleRow = (habitId: string, clientId: string, s: HabitSchedule) => ({
  habit_id: habitId, client_id: clientId,
  frequency: s.oneTimeDate ? "one_time" : s.daysOfWeek.length === 7 ? "daily" : "weekly",
  days_of_week: s.oneTimeDate ? [] : s.daysOfWeek, one_time_date: s.oneTimeDate, effective_from: s.from, effective_to: s.to,
});

const mapWeek = (w: any): ProgramWeek => ({
  weekNumber: w.week_number, title: w.title, focusAreas: w.focus_areas ?? [], content: Array.isArray(w.content) ? w.content : [],
});

const ASSESSMENT_COLUMNS = {
  mentalWellbeing: "mental_wellbeing", physicalFitness: "physical_fitness", nutritionHabits: "nutrition_habits",
  personalDiscipline: "personal_discipline", professionalFulfillment: "professional_fulfillment",
  workLifeBalance: "work_life_balance", selfConfidence: "self_confidence", personalDirection: "personal_direction",
} as const;
const mapAssessment = (a: any): Assessment => ({
  id: a.id, clientId: a.client_id, kind: a.kind, dueDate: a.due_date, completedAt: a.completed_at,
  scores: Object.fromEntries(Object.entries(ASSESSMENT_COLUMNS).map(([k, col]) => [k, a[col]]).filter(([, v]) => v !== null)),
});

const mapOnboarding = (r: any): ClientOnboarding => ({
  clientId: r.client_id, steps: r.steps ?? {}, responses: r.responses ?? {}, completedAt: r.completed_at, createdAt: r.created_at,
});
const mapConsent = (r: any): ConsentRecord => ({
  id: r.id, userId: r.user_id, consentType: r.consent_type, documentVersion: r.document_version, granted: r.granted,
  grantedAt: r.granted_at, revokedAt: r.revoked_at, source: r.source,
});

/** RPC refusals raised on purpose by the onboarding functions carry a user-safe message. */
const SAFE_RPC_CODES = new Set(["P0001", "22023", "23P01"]);
function rpcCheck(res: { error: { code?: string; message: string } | null }, what: string) {
  if (!res.error) return;
  if (res.error.code && SAFE_RPC_CODES.has(res.error.code)) {
    throw new RepoUserError(res.error.code === "23P01" ? "That time was just taken. Pick another." : res.error.message);
  }
  throw new Error(`Database error while saving ${what}`);
}

const mapTask = (t: any): MentorTask => ({
  id: t.id,
  mentorId: t.mentor_id,
  clientId: t.client_id,
  title: t.title,
  notes: t.notes,
  priority: t.priority,
  showInPriorities: t.show_in_priorities,
  dueDate: t.due_date,
  completedAt: t.completed_at,
  createdAt: t.created_at,
});

/**
 * Runs as the signed-in user (RLS applies). The scheduled reminder runner passes the service-role client
 * instead; it is the only caller that does, and it only reads.
 */
export async function createSupabaseRepository(client?: SupabaseClient): Promise<Repository> {
  const sb: SupabaseClient = client ?? (await createSupabaseServerClient());

  /** Removed clients (migration 40) keep their records but drop out of every list and access check. */
  const withoutRemoved = async (ids: string[]): Promise<string[]> => {
    if (!ids.length) return ids;
    const res = await sb.from("profiles").select("id").in("id", ids).is("deactivated_at", null);
    const keep = new Set(rows(res, "active clients").map((r: any) => r.id as string));
    return ids.filter((id) => keep.has(id));
  };  const repo: Repository = {
    async getProfile(userId) {
      const [p, r] = await Promise.all([
        sb.from("profiles").select("*").eq("id", userId).maybeSingle(),
        sb.from("user_roles").select("role").eq("user_id", userId),
      ]);
      const row = check(p, "profile");
      if (!row) return null;
      return mapProfile(row, (check(r, "roles") ?? []).map((x: any) => x.role));
    },
    async listClientIdsForMentor(mentorId) {
      const res = await sb.from("mentor_client_assignments").select("client_id").eq("mentor_id", mentorId).is("ended_at", null);
      return withoutRemoved(rows(res, "assignments").map((r: any) => r.client_id));
    },
    async listAllClientIds() {
      const res = await sb.from("client_profiles").select("client_id");
      return withoutRemoved(rows(res, "clients").map((r: any) => r.client_id));
    },
    async getMentorIdForClient(clientId) {
      const res = await sb.from("mentor_client_assignments").select("mentor_id").eq("client_id", clientId).is("ended_at", null).eq("is_primary", true).maybeSingle();
      return (check(res, "assignment") as any)?.mentor_id ?? null;
    },
    async getMentorSettings(mentorId): Promise<MentorSettings> {
      const res = await sb.from("mentor_settings").select("*").eq("mentor_id", mentorId).maybeSingle();
      const s: any = check(res, "mentor settings");
      if (!s) return { mentorId, ...DEFAULT_MENTOR_SETTINGS };
      return {
        mentorId,
        timezone: s.timezone,
        workingDays: s.working_days,
        unavailableDays: s.unavailable_days,
        morningReviewTime: time(s.morning_review_time)!,
        afternoonReviewTime: time(s.afternoon_review_time)!,
        weeklyPrepDay: s.weekly_prep_day,
        sessionDurationMinutes: s.session_duration_minutes,
        bufferMinutes: s.buffer_minutes,
        workdayStart: time(s.workday_start)!,
        workdayEnd: time(s.workday_end)!,
        awayMessage: s.away_message,
      };
    },
    async saveMentorSettings(m) {
      check(
        await sb.from("mentor_settings").upsert({
          mentor_id: m.mentorId, timezone: m.timezone, working_days: m.workingDays, unavailable_days: m.unavailableDays,
          workday_start: m.workdayStart, workday_end: m.workdayEnd, morning_review_time: m.morningReviewTime, afternoon_review_time: m.afternoonReviewTime,
          weekly_prep_day: m.weeklyPrepDay, session_duration_minutes: m.sessionDurationMinutes, buffer_minutes: m.bufferMinutes, away_message: m.awayMessage,
        }),
        "mentor settings",
      );
    },

    async loadClients(clientIds, opts) {
      if (clientIds.length === 0) return [];
      const ids = clientIds;
      const historyFrom = new Date(Date.now() - 120 * 86_400_000).toISOString().slice(0, 10);
      const notesQuery = sb.from("session_notes").select("*").in("client_id", ids).order("created_at", { ascending: false }).limit(200);
      const [profiles, roles, cps, assigns, enrollments, weeks, habits, completions, rest, checkins, assessments, goals, weekly, sessions, appts, notes, convos, workouts, lifestyle, payments, onboarding, consents, templateWeeks, itemDone] =
        await Promise.all([
          sb.from("profiles").select("*").in("id", ids),
          sb.from("user_roles").select("user_id, role").in("user_id", ids),
          sb.from("client_profiles").select("*").in("client_id", ids),
          sb.from("mentor_client_assignments").select("client_id, mentor_id").in("client_id", ids).is("ended_at", null).eq("is_primary", true),
          sb.from("program_enrollments").select("*, coaching_programs(name), program_templates(duration_weeks)").in("client_id", ids).in("status", ["active", "paused"]),
          sb.from("enrollment_weeks").select(opts.includePrivateNotes ? "enrollment_id, client_id, week_number, title, focus_areas, content, mentor_notes" : "enrollment_id, client_id, week_number, title, focus_areas, content").in("client_id", ids),
          sb.from("habits").select("*, habit_schedules(*)").in("client_id", ids),
          sb.from("habit_completions").select("*").in("client_id", ids).gte("completion_date", historyFrom),
          sb.from("rest_days").select("client_id, rest_date").in("client_id", ids).gte("rest_date", historyFrom),
          sb.from("daily_checkins").select("*").in("client_id", ids).gte("checkin_date", historyFrom),
          sb.from("client_assessments").select("*").in("client_id", ids),
          sb.from("goals").select("*, goal_milestones(*), goal_updates(*)").in("client_id", ids),
          sb.from("weekly_checkins").select("client_id, week_start, big_three").in("client_id", ids).gte("week_start", historyFrom),
          opts.includePrivateNotes ? sb.from("coaching_sessions").select("*").in("client_id", ids) : Promise.resolve({ data: [], error: null }),
          sb.from("appointments").select("*").in("client_id", ids).gte("starts_at", new Date(Date.now() - 70 * 86_400_000).toISOString()),
          opts.includePrivateNotes ? notesQuery : notesQuery.eq("visibility", "client"),
          sb.from("conversations").select("id, client_id, messages(id, sender_id, body, created_at, read_at, is_draft, deleted_at)").in("client_id", ids),
          sb.from("workout_sessions").select("*").in("client_id", ids).gte("performed_on", historyFrom),
          sb.from("lifestyle_logs").select("*").in("client_id", ids).gte("log_date", historyFrom),
          opts.includePayments
            ? sb.from("payments").select("*, products(kind, name), payment_plans(installment_count)").in("client_id", ids)
            : Promise.resolve({ data: [], error: null }),
          sb.from("client_onboarding").select("*").in("client_id", ids),
          sb.from("consent_records").select("*").in("user_id", ids),
          sb.from("program_weeks").select("week_number, title, focus_areas, content, program_templates!inner(is_default)").eq("program_templates.is_default", true),
          sb.from("week_item_completions").select("client_id, enrollment_id, item_id, week_number, completed_at").in("client_id", ids),
        ]);
      const template: ProgramWeek[] = rows(templateWeeks, "program template").length
        ? rows(templateWeeks, "program template").map(mapWeek).sort((a, b) => a.weekNumber - b.weekNumber)
        : DEFAULT_PROGRAM_WEEKS;

      // Clients cannot read enrollment_weeks (contains private mentor notes) → RPC returns their own weeks.
      let weekRows: any[] = rows(weeks, "program weeks");
      if (weekRows.length === 0) {
        const rpc = await sb.rpc("my_program_weeks");
        if (!rpc.error) weekRows = rpc.data ?? [];
      }

      const P = check(profiles, "profiles") as any[];
      const R = check(roles, "roles") as any[];
      const out: ClientDataSet[] = [];
      for (const id of ids) {
        const p = P.find((x) => x.id === id);
        const cp: any = (check(cps, "client profiles") as any[]).find((x) => x.client_id === id);
        if (!p || !cp) continue;
        const e: any = (check(enrollments, "enrollments") as any[]).find((x) => x.client_id === id);
        const of = (rows: any) => (rows as any[]).filter((r) => r.client_id === id);
        const clientWeeks = weekRows.filter((w) => w.client_id === id);
        out.push({
          profile: mapProfile(p, R.filter((r) => r.user_id === id).map((r) => r.role)),
          clientProfile: {
            clientId: id,
            status: cp.status,
            occupation: cp.occupation,
            isBusinessOwner: cp.is_business_owner,
            primaryGoals: cp.primary_goals ?? [],
            faithCommitmentsEnabled: cp.faith_commitments_enabled,
            nutritionFeaturesEnabled: cp.nutrition_features_enabled,
            weightFeaturesEnabled: cp.weight_features_enabled,
            aiProcessingEnabled: cp.ai_processing_enabled,
            reminderEmails: cp.reminder_emails ?? true,
          },
          mentorId: (check(assigns, "assignments") as any[]).find((a) => a.client_id === id)?.mentor_id ?? null,
          enrollment: e
            ? {
                id: e.id,
                clientId: id,
                mentorId: e.mentor_id,
                programName: e.coaching_programs?.name ?? "Mentorship",
                startDate: e.start_date,
                endDate: e.end_date,
                status: e.status,
                durationWeeks: e.program_templates?.duration_weeks ?? 8,
              }
            : null,
          programWeeks: template.map((t) => {
            const w = clientWeeks.find((x) => x.week_number === t.weekNumber && (!e || x.enrollment_id === e.id));
            if (!w) return { ...t, mentorNotes: null, customized: false };
            const mine = mapWeek(w);
            return { ...mine, customized: weekDiffers(mine, t), ...(opts.includePrivateNotes ? { mentorNotes: w.mentor_notes ?? null } : {}) };
          }),
          habits: of(check(habits, "habits")).map(mapHabit),
          completions: of(check(completions, "completions")).map((c) => ({
            id: c.id, habitId: c.habit_id, clientId: id, date: c.completion_date, status: c.status,
            valueNumeric: c.value_numeric === null ? null : Number(c.value_numeric), textResponse: c.text_response, clientNote: c.client_note, updatedAt: c.updated_at,
          })),
          restDays: of(check(rest, "rest days")).map((r) => ({ clientId: id, date: r.rest_date })),
          checkins: of(check(checkins, "check-ins")).map((c) => ({
            id: c.id, clientId: id, date: c.checkin_date, wentWell: c.went_well, challenge: c.challenge, tomorrowFocus: c.tomorrow_focus,
            notes: c.notes, mentorCheckinRequested: c.mentor_checkin_requested, mentorAcknowledgedAt: c.mentor_acknowledged_at, submittedAt: c.submitted_at,
          })),
          assessments: of(check(assessments, "assessments")).map(mapAssessment),
          goals: of(check(goals, "goals")).map((g) => ({
            id: g.id, clientId: id, pillar: g.pillar, category: g.category, title: g.title, why: g.why, measurableOutcome: g.measurable_outcome,
            targetDate: g.target_date, progressPct: g.progress_pct, status: g.status, isPrimary: g.is_primary,
            milestones: (g.goal_milestones ?? [])
              .sort((a: any, b: any) => a.sort_order - b.sort_order)
              .map((m: any) => ({ id: m.id, title: m.title, dueDate: m.due_date, completedAt: m.completed_at })),
            updates: (g.goal_updates ?? [])
              .sort((a: any, b: any) => (a.created_at < b.created_at ? -1 : 1))
              .map((u: any) => ({ id: u.id, goalId: g.id, authorId: u.author_id, kind: u.kind, body: u.body, progressPct: u.progress_pct, createdAt: u.created_at })),
          })),
          bigThree: of(check(weekly, "weekly check-ins")).map((w) => ({ weekStart: w.week_start, items: Array.isArray(w.big_three) ? w.big_three : [] })),
          appointments: of(check(appts, "appointments")).map((a) => ({
            id: a.id, mentorId: a.mentor_id, clientId: id, kind: a.kind, startsAt: a.starts_at, endsAt: a.ends_at, status: a.status, meetingUrl: a.meeting_url,
          })),
          notes: of(check(notes, "notes")).map((n) => ({ id: n.id, clientId: id, sessionId: n.session_id, authorId: n.author_id, visibility: n.visibility, body: n.body, createdAt: n.created_at })),
          sessions: opts.includePrivateNotes ? of(check(sessions, "sessions")).map(mapSession) : undefined,
          messages: of(check(convos, "conversations")).flatMap((c) =>
            (c.messages ?? [])
              .filter((m: any) => !m.is_draft && !m.deleted_at)
              .map((m: any) => ({ id: m.id, clientId: id, senderId: m.sender_id, body: m.body, createdAt: m.created_at, readAt: m.read_at })),
          ),
          workouts: of(check(workouts, "workouts")).map((w) => ({
            id: w.id, clientId: id, performedOn: w.performed_on, kind: w.kind, title: w.title ?? "Workout", durationMinutes: w.duration_minutes, perceivedEffort: w.perceived_effort,
          })),
          lifestyle: of(check(lifestyle, "lifestyle")).map((l) => ({ clientId: id, date: l.log_date, sleepHours: l.sleep_hours === null ? null : Number(l.sleep_hours), energyLevel: l.energy_level })),
          payments: opts.includePayments
            ? of(check(payments, "payments")).map((x) => ({
                id: x.id, clientId: id, description: x.products?.name ?? "Payment", amountCents: x.amount_cents, status: x.status, dueDate: x.due_date,
                paidAt: x.paid_at, installmentNumber: x.installment_number, installmentsTotal: x.payment_plans?.installment_count ?? null, productKind: x.products?.kind ?? "custom", refundedAmountCents: x.refunded_amount_cents ?? 0,
              }))
            : undefined,
          onboarding: (() => {
            const r = of(check(onboarding, "onboarding"))[0];
            return r ? mapOnboarding(r) : null;
          })(),
          consents: (check(consents, "consents") as any[]).filter((c) => c.user_id === id).map(mapConsent),
          weekItemCompletions: of(check(itemDone, "program check-offs"))
            .filter((c) => !e || c.enrollment_id === e.id)
            .map((c) => ({ itemId: c.item_id, weekNumber: c.week_number, completedAt: c.completed_at })),
        });
      }
      return out;
    },

    async listMentorTasks(mentorId) {
      return rows(await sb.from("mentor_tasks").select("*").eq("mentor_id", mentorId), "tasks").map(mapTask);
    },
    async listPriorityActions(mentorId) {
      return rows(await sb.from("priority_actions").select("*").eq("mentor_id", mentorId), "priority actions").map((a: any) => ({
        mentorId: a.mentor_id, clientId: a.client_id, priorityKey: a.priority_key, status: a.status, snoozedUntil: a.snoozed_until, levelOverride: a.level_override, updatedAt: a.updated_at,
      }));
    },
    async getHabit(habitId) {
      const row = check(await sb.from("habits").select("*, habit_schedules(*)").eq("id", habitId).maybeSingle(), "habit");
      return row ? mapHabit(row) : null;
    },
    async getCheckin(checkinId) {
      const c: any = check(await sb.from("daily_checkins").select("*").eq("id", checkinId).maybeSingle(), "check-in");
      return c
        ? { id: c.id, clientId: c.client_id, date: c.checkin_date, wentWell: c.went_well, challenge: c.challenge, tomorrowFocus: c.tomorrow_focus, notes: c.notes, mentorCheckinRequested: c.mentor_checkin_requested, mentorAcknowledgedAt: c.mentor_acknowledged_at, submittedAt: c.submitted_at }
        : null;
    },
    async getMentorTask(taskId) {
      const t = check(await sb.from("mentor_tasks").select("*").eq("id", taskId).maybeSingle(), "task");
      return t ? mapTask(t) : null;
    },

    async createHabit(i) {
      const existing = rows(await sb.from("habits").select("sort_order").eq("client_id", i.clientId), "habits");
      const sortOrder = Math.max(0, ...existing.map((r: any) => r.sort_order ?? 0)) + 1;
      const created: any = check(
        await sb.from("habits").insert({ ...habitRow(i), client_id: i.clientId, created_by: i.createdBy, start_date: i.startDate, sort_order: sortOrder }).select("id").single(),
        "habit",
      );
      check(
        await sb.from("habit_schedules").insert(scheduleRow(created.id, i.clientId, { from: i.startDate, to: null, daysOfWeek: i.daysOfWeek, oneTimeDate: i.oneTimeDate })),
        "habit schedule",
      );
      return created.id as string;
    },
    async updateHabit(habitId, fields, schedules) {
      const h: any = check(await sb.from("habits").update(habitRow(fields)).eq("id", habitId).select("client_id").single(), "habit");
      if (schedules) {
        // Replace the history in one pass: remove versions, then insert the new list.
        check(await sb.from("habit_schedules").delete().eq("habit_id", habitId), "habit schedule");
        check(await sb.from("habit_schedules").insert(schedules.map((s) => scheduleRow(habitId, h.client_id, s))), "habit schedule");
      }
    },
    async adjustMyCommitment(_clientId, habitId, i) {
      const r = await sb.rpc("adjust_my_commitment", { p_habit: habitId, p_time: i.scheduledTime, p_block: i.dayBlock ?? null, p_reminder: i.reminderTime, p_set_schedule: i.setSchedule });
      if (r.error) {
        if (r.error.message.includes("not permitted")) throw new RepoUserError("Your mentor sets the time for this one.");
        throw new Error("adjust commitment failed");
      }
    },
    async setRestDay({ clientId, date, on, createdBy }) {
      if (on) check(await sb.from("rest_days").upsert({ client_id: clientId, rest_date: date, created_by: createdBy }, { onConflict: "client_id,rest_date" }), "rest day");
      else check(await sb.from("rest_days").delete().eq("client_id", clientId).eq("rest_date", date), "rest day");
    },

    async getGoal(goalId) {
      const g: any = check(await sb.from("goals").select("*, goal_milestones(*)").eq("id", goalId).maybeSingle(), "goal");
      return g
        ? { id: g.id, clientId: g.client_id, pillar: g.pillar, category: g.category, title: g.title, why: g.why, measurableOutcome: g.measurable_outcome, targetDate: g.target_date,
            progressPct: g.progress_pct, status: g.status, isPrimary: g.is_primary,
            milestones: (g.goal_milestones ?? []).map((m: any) => ({ id: m.id, title: m.title, dueDate: m.due_date, completedAt: m.completed_at })) }
        : null;
    },
    async createGoal({ clientId, createdBy, ...f }) {
      if (f.isPrimary) check(await sb.from("goals").update({ is_primary: false }).eq("client_id", clientId), "goal");
      const g: any = check(await sb.from("goals").insert({ ...goalRow(f), client_id: clientId, created_by: createdBy }).select("id").single(), "goal");
      return g.id as string;
    },
    async updateGoal(goalId, f) {
      if (f.isPrimary) {
        const g: any = check(await sb.from("goals").select("client_id").eq("id", goalId).single(), "goal");
        check(await sb.from("goals").update({ is_primary: false }).eq("client_id", g.client_id).neq("id", goalId), "goal");
      }
      check(await sb.from("goals").update(goalRow(f)).eq("id", goalId), "goal");
    },
    async addMilestone({ goalId, clientId, title, dueDate }) {
      const existing = rows(await sb.from("goal_milestones").select("sort_order").eq("goal_id", goalId), "milestones");
      const sortOrder = Math.max(-1, ...existing.map((m: any) => m.sort_order ?? 0)) + 1;
      check(await sb.from("goal_milestones").insert({ goal_id: goalId, client_id: clientId, title, due_date: dueDate, sort_order: sortOrder }), "milestone");
    },
    async setMilestoneCompleted(milestoneId, completed) {
      check(await sb.from("goal_milestones").update({ completed_at: completed ? new Date().toISOString() : null }).eq("id", milestoneId), "milestone");
    },
    async deleteMilestone(milestoneId) {
      check(await sb.from("goal_milestones").delete().eq("id", milestoneId), "milestone");
    },
    async addGoalUpdate(u) {
      check(
        await sb.from("goal_updates").insert({ goal_id: u.goalId, client_id: u.clientId, author_id: u.authorId, kind: u.kind, body: u.body, progress_pct: u.progressPct }),
        "goal update",
      );
      if (u.progressPct !== null) check(await sb.from("goals").update({ progress_pct: u.progressPct }).eq("id", u.goalId), "goal");
    },
    async saveBigThree({ clientId, weekStart, items }) {
      check(await sb.from("weekly_checkins").upsert({ client_id: clientId, week_start: weekStart, big_three: items }, { onConflict: "client_id,week_start" }), "big three");
    },

    async upsertCompletion(i) {
      check(
        await sb.from("habit_completions").upsert(
          { habit_id: i.habitId, client_id: i.clientId, completion_date: i.date, status: i.status, value_numeric: i.valueNumeric, text_response: i.textResponse, client_note: i.clientNote, recorded_by: i.recordedBy },
          { onConflict: "habit_id,completion_date" },
        ),
        "completion",
      );
    },
    async deleteCompletion(habitId, date) {
      check(await sb.from("habit_completions").delete().eq("habit_id", habitId).eq("completion_date", date), "completion");
    },
    async upsertCheckin(i) {
      check(
        await sb.from("daily_checkins").upsert(
          { client_id: i.clientId, checkin_date: i.date, went_well: i.wentWell, challenge: i.challenge, tomorrow_focus: i.tomorrowFocus, notes: i.notes, mentor_checkin_requested: i.mentorCheckinRequested, submitted_at: new Date().toISOString() },
          { onConflict: "client_id,checkin_date" },
        ),
        "check-in",
      );
    },
    async acknowledgeCheckin(checkinId) {
      check(await sb.from("daily_checkins").update({ mentor_acknowledged_at: new Date().toISOString() }).eq("id", checkinId), "check-in");
    },
    async upsertPriorityAction(i) {
      const row: Record<string, unknown> = { mentor_id: i.mentorId, client_id: i.clientId, priority_key: i.priorityKey, status: i.status, snoozed_until: i.snoozedUntil };
      if (i.levelOverride !== undefined) row.level_override = i.levelOverride;
      check(await sb.from("priority_actions").upsert(row, { onConflict: "mentor_id,priority_key" }), "priority action");
    },
    async updateClientStatus(clientId, status) {
      check(await sb.from("client_profiles").update({ status }).eq("client_id", clientId), "client status");
    },
    async insertNote(i) {
      check(await sb.from("session_notes").insert({ client_id: i.clientId, author_id: i.authorId, visibility: i.visibility, body: i.body, session_id: i.sessionId ?? null }), "note");
    },
    async getSession(sessionId) {
      const r = check(await sb.from("coaching_sessions").select("*").eq("id", sessionId).maybeSingle(), "session");
      return r ? mapSession(r) : null;
    },
    async ensureSession({ clientId, mentorId, appointmentId, weekNumber }) {
      if (appointmentId) {
        const r = check(await sb.from("coaching_sessions").select("*").eq("appointment_id", appointmentId).maybeSingle(), "session");
        if (r) return mapSession(r);
      }
      const created = check(
        await sb.from("coaching_sessions").insert({ client_id: clientId, mentor_id: mentorId, appointment_id: appointmentId, week_number: weekNumber }).select("*").single(),
        "session",
      );
      return mapSession(created);
    },
    async updateSession(sessionId, p) {
      const map: Record<string, unknown> = {
        status: p.status, started_at: p.startedAt, completed_at: p.completedAt, logged_minutes: p.loggedMinutes,
        summary_draft: p.summaryDraft, summary_approved_at: p.summaryApprovedAt, summary_sent_at: p.summarySentAt,
      };
      check(await sb.from("coaching_sessions").update(Object.fromEntries(Object.entries(map).filter(([, v]) => v !== undefined))).eq("id", sessionId), "session");
    },
    async setAppointmentStatus(appointmentId, status) {
      check(await sb.from("appointments").update({ status }).eq("id", appointmentId), "appointment");
    },
    async insertMentorTask(t) {
      check(
        await sb.from("mentor_tasks").insert({ mentor_id: t.mentorId, client_id: t.clientId, title: t.title, notes: t.notes, priority: t.priority, show_in_priorities: t.showInPriorities, due_date: t.dueDate }),
        "task",
      );
    },
    async setMentorTaskCompleted(taskId, completed) {
      check(await sb.from("mentor_tasks").update({ completed_at: completed ? new Date().toISOString() : null }).eq("id", taskId), "task");
    },
    async markMessagesRead(clientId, from) {
      const convos = check(await sb.from("conversations").select("id").eq("client_id", clientId), "conversations") as any[];
      if (!convos.length) return;
      const q = sb.from("messages").update({ read_at: new Date().toISOString() }).in("conversation_id", convos.map((c) => c.id)).is("read_at", null);
      check(await (from === "client" ? q.eq("sender_id", clientId) : q.neq("sender_id", clientId)), "messages");
    },
    async sendMessage(i) {
      let convo: any = check(await sb.from("conversations").select("id").eq("client_id", i.clientId).eq("mentor_id", i.mentorId).maybeSingle(), "conversation");
      if (!convo) {
        convo = check(await sb.from("conversations").insert({ client_id: i.clientId, mentor_id: i.mentorId }).select("id").single(), "conversation");
      }
      check(await sb.from("messages").insert({ conversation_id: convo.id, sender_id: i.senderId, body: i.body }), "message");
      check(await sb.from("conversations").update({ last_message_at: new Date().toISOString() }).eq("id", convo.id), "conversation");
    },
    async messageSummaries(clientIds) {
      if (!clientIds.length) return [];
      const convos = check(await sb.from("conversations").select("id, client_id").in("client_id", clientIds), "conversations") as any[];
      const byConvo = new Map(convos.map((c) => [c.id, c.client_id as string]));
      const out = new Map<string, MessageSummary>(clientIds.map((id) => [id, { clientId: id, unreadFromClient: 0, last: null }]));
      if (!convos.length) return [...out.values()];
      const ids = convos.map((c) => c.id);
      // One small query per conversation for the latest message (a handful of clients per mentor).
      const [unread, ...latest] = await Promise.all([
        sb.from("messages").select("conversation_id, sender_id").in("conversation_id", ids).is("read_at", null).eq("is_draft", false).is("deleted_at", null),
        ...ids.map((cid) => sb.from("messages").select("conversation_id, sender_id, body, created_at").eq("conversation_id", cid).eq("is_draft", false).is("deleted_at", null)
          .order("created_at", { ascending: false }).limit(1)),
      ]);
      for (const m of (check(unread, "unread") ?? []) as any[]) {
        const c = byConvo.get(m.conversation_id);
        if (c && m.sender_id === c) out.get(c)!.unreadFromClient++;
      }
      for (const m of latest.flatMap((r) => (check(r, "latest") ?? []) as any[])) {
        const c = byConvo.get(m.conversation_id);
        const s = c ? out.get(c) : undefined;
        if (s && (!s.last || m.created_at > s.last.createdAt)) s.last = { body: m.body, senderId: m.sender_id, createdAt: m.created_at };
      }
      return [...out.values()];
    },
    async getTemplate() {
      const t: any = check(await sb.from("program_templates").select("id, name, duration_weeks, program_weeks(week_number, title, focus_areas, content)").eq("is_default", true).maybeSingle(), "program template");
      if (!t) throw new Error("No default program template");
      return { id: t.id, name: t.name, durationWeeks: t.duration_weeks, weeks: (t.program_weeks ?? []).map(mapWeek).sort((a: ProgramWeek, b: ProgramWeek) => a.weekNumber - b.weekNumber) };
    },
    async saveTemplateWeek(templateId, w) {
      check(
        await sb.from("program_weeks").upsert({ template_id: templateId, week_number: w.weekNumber, title: w.title, focus_areas: w.focusAreas, content: w.content ?? [] }, { onConflict: "template_id,week_number" }),
        "program week",
      );
    },
    async saveEnrollmentWeek({ enrollmentId, clientId, week: w }) {
      check(
        await sb.from("enrollment_weeks").upsert(
          { enrollment_id: enrollmentId, client_id: clientId, week_number: w.weekNumber, title: w.title, focus_areas: w.focusAreas, content: w.content ?? [], mentor_notes: w.mentorNotes ?? null },
          { onConflict: "enrollment_id,week_number" },
        ),
        "client week",
      );
    },
    async setWeekItemCompleted({ clientId, enrollmentId, weekNumber, itemId, done }) {
      if (done) {
        check(await sb.from("week_item_completions").upsert({ client_id: clientId, enrollment_id: enrollmentId, week_number: weekNumber, item_id: itemId }, { onConflict: "enrollment_id,item_id", ignoreDuplicates: true }), "check-off");
      } else {
        check(await sb.from("week_item_completions").delete().eq("enrollment_id", enrollmentId).eq("item_id", itemId), "check-off");
      }
    },
    async getAssessment(assessmentId) {
      const r = check(await sb.from("client_assessments").select("*").eq("id", assessmentId).maybeSingle(), "assessment");
      return r ? mapAssessment(r) : null;
    },
    async submitAssessment(assessmentId, scores) {
      const row: Record<string, unknown> = Object.fromEntries(Object.entries(ASSESSMENT_COLUMNS).map(([k, col]) => [col, scores[k as keyof typeof scores]]));
      row.completed_at = new Date().toISOString(); // the database re-stamps this for clients
      const res = await sb.from("client_assessments").update(row).eq("id", assessmentId).is("completed_at", null).select("id");
      if (res.error) {
        if (res.error.code === "42501" || res.error.code === "22023") throw new RepoUserError(res.error.message);
        throw new Error("Database error while saving assessment");
      }
      if (!res.data?.length) throw new RepoUserError("This self-assessment has already been submitted.");
    },
    async getOnboarding(clientId) {
      const r = check(await sb.from("client_onboarding").select("*").eq("client_id", clientId).maybeSingle(), "onboarding");
      return r ? mapOnboarding(r) : null;
    },
    async saveOnboardingStep(clientId, step, responses) {
      const current = await repo.getOnboarding(clientId);
      if (!current || current.completedAt) throw new RepoUserError("Onboarding is already complete.");
      const steps = { ...current.steps, [step]: current.steps[step] ?? new Date().toISOString() };
      const patch: Record<string, unknown> = { steps };
      if (responses) patch.responses = { ...current.responses, ...responses };
      check(await sb.from("client_onboarding").update(patch).eq("client_id", clientId), "onboarding");
    },
    async updateIntake(clientId, responses) {
      const current = await repo.getOnboarding(clientId);
      if (!current) {
        // No record yet (enrolled before onboarding existed): create one that's already complete, so the
        // client isn't sent back through onboarding.
        check(await sb.from("client_onboarding").insert({ client_id: clientId, responses, completed_at: new Date().toISOString() }), "intake");
        return;
      }
      check(await sb.from("client_onboarding").update({ responses: { ...current.responses, ...responses } }).eq("client_id", clientId), "intake");
    },
    async completeOnboarding() {
      rpcCheck(await sb.rpc("complete_onboarding"), "onboarding");
    },
    async listConsents(userId) {
      return rows(await sb.from("consent_records").select("*").eq("user_id", userId), "consents").map(mapConsent);
    },
    async recordConsent(i) {
      check(
        await sb.from("consent_records").insert({ user_id: i.userId, consent_type: i.type, document_version: i.version, granted: i.granted, source: i.source }),
        "consent",
      );
    },
    async updateClientPreferences(clientId, patch) {
      const map: Record<string, unknown> = {
        occupation: patch.occupation, is_business_owner: patch.isBusinessOwner, nutrition_features_enabled: patch.nutritionFeaturesEnabled,
        weight_features_enabled: patch.weightFeaturesEnabled, faith_commitments_enabled: patch.faithCommitmentsEnabled, ai_processing_enabled: patch.aiProcessingEnabled,
        reminder_emails: patch.reminderEmails,
      };
      const row = Object.fromEntries(Object.entries(map).filter(([, v]) => v !== undefined));
      if (Object.keys(row).length) check(await sb.from("client_profiles").update(row).eq("client_id", clientId), "preferences");
    },
    async getBookingContext(_clientId, from, to) {
      const w: any = (check(await sb.rpc("my_mentor_booking_window"), "booking window") as any[] | null)?.[0];
      if (!w?.mentor_id) return { window: null, busy: [] };
      const busy = rows(await sb.rpc("my_mentor_busy_times", { p_from: from.toISOString(), p_to: to.toISOString() }), "availability");
      return {
        window: {
          mentorId: w.mentor_id, timezone: w.timezone, workingDays: w.working_days, unavailableDays: w.unavailable_days,
          workdayStart: time(w.workday_start)!, workdayEnd: time(w.workday_end)!, sessionDurationMinutes: w.session_duration_minutes, bufferMinutes: w.buffer_minutes,
        },
        busy: busy.map((b: any) => ({ startsAt: b.starts_at, endsAt: b.ends_at })),
      };
    },
    async bookOnboardingSessions(_clientId, starts) {
      rpcCheck(await sb.rpc("book_onboarding_sessions", { p_starts: starts }), "sessions");
    },
    async writeAudit(e) {
      check(
        await sb.rpc("write_audit_log", { p_action: e.action, p_entity_type: e.entityType, p_entity_id: e.entityId, p_client_id: e.clientId, p_metadata: {} }),
        "audit log",
      );
    },
  };
  return repo;
}
