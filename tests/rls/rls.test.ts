/**
 * Database-level authorization tests. Runs the real migrations on PostgreSQL with a minimal
 * Supabase auth shim (see supabase/tests/supabase-shim.sql), then acts as each role.
 * Run with: npm run test:db   (starts a throwaway cluster)
 */
import { readFileSync } from "node:fs";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.RLS_DATABASE_URL;
const d = url ? describe : describe.skip;

const U = {
  admin: "10000000-0000-4000-8000-000000000001",
  mentorA: "10000000-0000-4000-8000-000000000002",
  mentorB: "10000000-0000-4000-8000-000000000003",
  client1: "10000000-0000-4000-8000-000000000011",
  client2: "10000000-0000-4000-8000-000000000012",
};
const H1 = "20000000-0000-4000-8000-000000000001";
const H2 = "20000000-0000-4000-8000-000000000002";

let db: Client;

/** Run queries as a user (role authenticated + JWT sub) inside a rolled-back transaction. */
async function as<T>(uid: string | null, fn: (q: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>) => Promise<T>): Promise<T> {
  await db.query("begin");
  try {
    await db.query(`set local role ${uid ? "authenticated" : "anon"}`);
    if (uid) await db.query("select set_config('request.jwt.claim.sub', $1, true)", [uid]);
    return await fn((sql, params) => db.query(sql, params as unknown[]));
  } finally {
    await db.query("rollback");
  }
}

/** Run queries as the server's service role (webhooks / provisioning) inside a rolled-back transaction. */
async function asService<T>(fn: (q: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>) => Promise<T>): Promise<T> {
  await db.query("begin");
  try {
    await db.query("set local role service_role");
    return await fn((sql, params) => db.query(sql, params as unknown[]));
  } finally {
    await db.query("rollback");
  }
}

const count = async (uid: string | null, sql: string, params?: unknown[]) => as(uid, async (q) => Number((await q(sql, params)).rows.length));

d("Row Level Security", () => {
  beforeAll(async () => {
    db = new Client({ connectionString: url });
    await db.connect();
    // Fresh fixtures every run. Destructive, so only ever against a local throwaway cluster.
    const host = new URL(url!).hostname;
    if (!["127.0.0.1", "localhost"].includes(host)) throw new Error("RLS tests only run against a local database");
    await db.query("truncate auth.users, public.audit_logs cascade");
    const users: [string, string, string][] = [
      [U.admin, "admin@test.local", "Admin"],
      [U.mentorA, "a@test.local", "Mentor A"],
      [U.mentorB, "b@test.local", "Mentor B"],
      [U.client1, "c1@test.local", "Client One"],
      [U.client2, "c2@test.local", "Client Two"],
    ];
    for (const [id, email, name] of users) {
      await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3) on conflict do nothing", [id, email, { full_name: name }]);
    }
    await db.query(`insert into public.user_roles (user_id, role) values
      ($1,'super_admin'),($1,'mentor'),($2,'mentor'),($3,'mentor'),($4,'client'),($5,'client') on conflict do nothing`, [U.admin, U.mentorA, U.mentorB, U.client1, U.client2]);
    await db.query(`insert into public.mentor_client_assignments (mentor_id, client_id) values ($1,$2),($3,$4)`, [U.mentorA, U.client1, U.mentorB, U.client2]);
    await db.query(`insert into public.client_profiles (client_id) values ($1),($2)`, [U.client1, U.client2]);
    await db.query(`insert into public.habits (id, client_id, title, pillar, start_date) values ($1,$2,'Journal','mind','2026-12-01'),($3,$4,'Journal','mind','2026-12-01')`, [H1, U.client1, H2, U.client2]);
    await db.query(`insert into public.session_notes (client_id, author_id, visibility, body) values ($1,$2,'private','private note'),($1,$2,'client','shared note')`, [U.client1, U.mentorA]);
    await db.query(`insert into public.payments (client_id, amount_cents, status) values ($1, 200000, 'succeeded'), ($2, 27500, 'failed')`, [U.client1, U.client2]);
    const conv = await db.query(`insert into public.conversations (client_id, mentor_id) values ($1,$2) returning id`, [U.client1, U.mentorA]);
    await db.query(`insert into public.messages (conversation_id, sender_id, body) values ($1,$2,'hello')`, [conv.rows[0].id, U.mentorA]);
    await db.query(`insert into public.messages (conversation_id, sender_id, body, is_draft, generated_by_ai) values ($1,$2,'ai draft',true,true)`, [conv.rows[0].id, U.mentorA]);
    await db.query(`insert into public.daily_checkins (client_id, checkin_date, went_well, mentor_checkin_requested) values ($1,'2026-12-13','ok',true)`, [U.client1]);
  });

  afterAll(async () => {
    await db?.end();
  });

  it("anon can read nothing", async () => {
    await expect(count(null, "select * from public.profiles")).rejects.toThrow(/permission denied/);
    await expect(count(null, "select * from public.habits")).rejects.toThrow(/permission denied/);
  });

  it("a client sees only their own coaching data", async () => {
    expect(await count(U.client1, "select * from public.habits")).toBe(1);
    expect(await count(U.client1, "select * from public.habits where client_id = $1", [U.client2])).toBe(0);
    expect(await count(U.client1, "select * from public.client_profiles")).toBe(1);
    expect(await count(U.client1, "select * from public.profiles where id = $1", [U.client2])).toBe(0);
  });

  it("a client can read their assigned mentor's profile but not other mentors", async () => {
    expect(await count(U.client1, "select * from public.profiles where id = $1", [U.mentorA])).toBe(1);
    expect(await count(U.client1, "select * from public.profiles where id = $1", [U.mentorB])).toBe(0);
  });

  it("a client cannot write another client's data", async () => {
    await expect(
      as(U.client1, (q) => q("insert into public.habit_completions (habit_id, client_id, completion_date, status) values ($1,$2,'2026-12-14','completed')", [H2, U.client2])),
    ).rejects.toThrow(/row-level security|must match/);
    // Spoofing client_id on someone else's habit is also blocked by the consistency trigger.
    await expect(
      as(U.client1, (q) => q("insert into public.habit_completions (habit_id, client_id, completion_date, status) values ($1,$2,'2026-12-14','completed')", [H2, U.client1])),
    ).rejects.toThrow();
    const ok = await as(U.client1, (q) => q("insert into public.habit_completions (habit_id, client_id, completion_date, status) values ($1,$2,'2026-12-14','completed') returning id", [H1, U.client1]));
    expect(ok.rows).toHaveLength(1);
  });

  it("a client can undo their own completion but not another client's", async () => {
    const deleted = await as(U.client1, async (q) => {
      await q("insert into public.habit_completions (habit_id, client_id, completion_date, status) values ($1,$2,'2026-12-14','completed')", [H1, U.client1]);
      return q("delete from public.habit_completions where habit_id = $1 returning id", [H1]);
    });
    expect(deleted.rows).toHaveLength(1);
    const other = await as(U.client1, (q) => q("delete from public.habit_completions where habit_id = $1 returning id", [H2]));
    expect(other.rows).toHaveLength(0);
  });

  it("only coaches create commitments and change schedules", async () => {
    await expect(as(U.client1, (q) => q("insert into public.habits (client_id, title, pillar, start_date) values ($1,'Sneaky','mind','2026-12-01')", [U.client1]))).rejects.toThrow(/row-level security/);
    await expect(as(U.client1, (q) => q("insert into public.habit_schedules (habit_id, client_id, frequency, days_of_week, effective_from) values ($1,$2,'weekly','{1}','2026-12-14')", [H1, U.client1]))).rejects.toThrow(/row-level security/);
    const ok = await as(U.mentorA, async (q) => {
      await q("insert into public.habit_schedules (habit_id, client_id, frequency, days_of_week, effective_from, effective_to) values ($1,$2,'weekly','{1,3}','2026-12-01','2026-12-13')", [H1, U.client1]);
      await q("insert into public.habit_schedules (habit_id, client_id, frequency, days_of_week, effective_from) values ($1,$2,'weekly','{2}','2026-12-14')", [H1, U.client1]);
      return q("delete from public.habit_schedules where habit_id = $1 returning id", [H1]);
    });
    expect(ok.rows).toHaveLength(2);
    await expect(as(U.mentorB, (q) => q("insert into public.habit_schedules (habit_id, client_id, frequency, days_of_week, effective_from) values ($1,$2,'weekly','{2}','2026-12-14')", [H1, U.client1]))).rejects.toThrow(/row-level security|must match/);
  });

  it("rest days: client and coach can set them, other mentors cannot", async () => {
    const r = await as(U.client1, (q) => q("insert into public.rest_days (client_id, rest_date) values ($1,'2026-12-20') returning id", [U.client1]));
    expect(r.rows).toHaveLength(1);
    await expect(as(U.mentorB, (q) => q("insert into public.rest_days (client_id, rest_date) values ($1,'2026-12-20')", [U.client1]))).rejects.toThrow(/row-level security/);
  });

  it("goal updates: clients post progress only, mentor feedback is coach-only, authors can't be spoofed", async () => {
    const goal = await db.query("insert into public.goals (client_id, pillar, title) values ($1,'purpose','Grow revenue') returning id", [U.client1]);
    const G = goal.rows[0].id;
    const insert = "insert into public.goal_updates (goal_id, client_id, author_id, kind, body) values ($1,$2,$3,$4,'x') returning id";
    await expect(as(U.client1, (q) => q(insert, [G, U.client1, U.client1, "progress"]))).resolves.toMatchObject({ rows: [{}] });
    await expect(as(U.client1, (q) => q(insert, [G, U.client1, U.client1, "feedback"]))).rejects.toThrow(/row-level security/);
    await expect(as(U.client1, (q) => q(insert, [G, U.client1, U.mentorA, "progress"]))).rejects.toThrow(/row-level security/);
    await expect(as(U.mentorA, (q) => q(insert, [G, U.client1, U.mentorA, "feedback"]))).resolves.toMatchObject({ rows: [{}] });
    await expect(as(U.mentorB, (q) => q(insert, [G, U.client1, U.mentorB, "feedback"]))).rejects.toThrow(/row-level security/);
    await expect(as(U.client2, (q) => q(insert, [G, U.client2, U.client2, "progress"]))).rejects.toThrow(/must match|row-level security/);
    await db.query("insert into public.goal_updates (goal_id, client_id, author_id, kind, body) values ($1,$2,$3,'feedback','visible')", [G, U.client1, U.mentorA]);
    expect(await count(U.client1, "select * from public.goal_updates")).toBe(1);
    expect(await count(U.client2, "select * from public.goal_updates")).toBe(0);
    expect(await count(U.mentorB, "select * from public.goal_updates")).toBe(0);
  });

  it("Big Three: client and coach can write, other clients cannot read", async () => {
    await as(U.client1, (q) => q("insert into public.weekly_checkins (client_id, week_start, big_three) values ($1,'2026-12-14','[{\"text\":\"a\",\"done\":false}]')", [U.client1]));
    await expect(as(U.client2, (q) => q("insert into public.weekly_checkins (client_id, week_start) values ($1,'2026-12-14')", [U.client1]))).rejects.toThrow(/row-level security/);
  });

  it("mentor settings: each mentor edits only their own; clients can't write them", async () => {
    await as(U.mentorA, (q) => q("insert into public.mentor_settings (mentor_id, morning_review_time) values ($1,'06:45')", [U.mentorA]));
    await expect(as(U.mentorA, (q) => q("insert into public.mentor_settings (mentor_id) values ($1)", [U.mentorB]))).rejects.toThrow(/row-level security/);
    await expect(as(U.client1, (q) => q("insert into public.mentor_settings (mentor_id) values ($1)", [U.client1]))).rejects.toThrow(/row-level security/);
  });

  it("coaching sessions (with unapproved summary drafts) are invisible to clients and other mentors", async () => {
    const r = await db.query("insert into public.coaching_sessions (client_id, mentor_id, status, summary_draft) values ($1,$2,'completed','draft text') returning id", [U.client1, U.mentorA]);
    await db.query("insert into public.session_notes (client_id, author_id, session_id, visibility, body) values ($1,$2,$3,'private','session private')", [U.client1, U.mentorA, r.rows[0].id]);
    expect(await count(U.client1, "select * from public.coaching_sessions")).toBe(0);
    expect(await count(U.mentorB, "select * from public.coaching_sessions")).toBe(0);
    expect(await count(U.mentorA, "select * from public.coaching_sessions")).toBe(1);
    expect(await count(U.client1, "select * from public.session_notes where body = 'session private'")).toBe(0);
    await expect(as(U.client1, (q) => q("update public.coaching_sessions set summary_approved_at = now() returning id"))).resolves.toMatchObject({ rows: [] });
    // In-call "for summary" notes stay coach-only until the summary is approved.
    await db.query("insert into public.session_notes (client_id, author_id, session_id, visibility, body) values ($1,$2,$3,'summary','for summary')", [U.client1, U.mentorA, r.rows[0].id]);
    expect(await count(U.client1, "select * from public.session_notes where body = 'for summary'")).toBe(0);
    expect(await count(U.mentorA, "select * from public.session_notes where body = 'for summary'")).toBe(1);
    await db.query("delete from public.coaching_sessions where id = $1", [r.rows[0].id]);
    await db.query("delete from public.session_notes where body in ('session private','for summary')");
  });

  it("private mentor notes are never visible to the client", async () => {
    const rows = await as(U.client1, async (q) => (await q("select visibility from public.session_notes")).rows);
    expect(rows.map((r) => r.visibility)).toEqual(["client"]);
    expect(await count(U.mentorA, "select * from public.session_notes")).toBe(2);
  });

  it("mentors see only assigned clients", async () => {
    expect(await count(U.mentorA, "select * from public.habits")).toBe(1);
    expect(await count(U.mentorA, "select * from public.habits where client_id = $1", [U.client2])).toBe(0);
    expect(await count(U.mentorB, "select * from public.session_notes")).toBe(0);
    await expect(
      as(U.mentorA, (q) => q("insert into public.session_notes (client_id, author_id, visibility, body) values ($1,$2,'private','x')", [U.client2, U.mentorA])),
    ).rejects.toThrow(/row-level security/);
  });

  it("the super administrator sees all clients", async () => {
    expect(await count(U.admin, "select * from public.habits")).toBe(2);
    expect(await count(U.admin, "select * from public.client_profiles")).toBe(2);
  });

  it("payments: client sees own, mentor sees only their clients', admin sees all, nobody writes via the API", async () => {
    expect(await count(U.client1, "select * from public.payments")).toBe(1);
    expect(await count(U.mentorA, "select * from public.payments")).toBe(1);
    expect(await count(U.mentorA, "select * from public.payments where client_id = $1", [U.client2])).toBe(0);
    await expect(as(U.mentorA, (q) => q("update public.payments set status = 'refunded' returning id"))).resolves.toMatchObject({ rows: [] });
    expect(await count(U.admin, "select * from public.payments")).toBe(2);
    await expect(as(U.client1, (q) => q("insert into public.payments (client_id, amount_cents, status) values ($1, 1, 'succeeded')", [U.client1]))).rejects.toThrow(/row-level security/);
    await expect(as(U.admin, (q) => q("update public.payments set status = 'refunded' returning id"))).resolves.toMatchObject({ rows: [] });
  });

  it("clients cannot escalate their own role or reassign mentors", async () => {
    await expect(as(U.client1, (q) => q("insert into public.user_roles (user_id, role) values ($1, 'super_admin')", [U.client1]))).rejects.toThrow(/row-level security/);
    await expect(as(U.client1, (q) => q("insert into public.mentor_client_assignments (mentor_id, client_id) values ($1,$2)", [U.mentorB, U.client1]))).rejects.toThrow(/row-level security/);
  });

  it("clients cannot change their mentor-assigned status", async () => {
    await expect(as(U.client1, (q) => q("update public.client_profiles set status = 'graduated' where client_id = $1", [U.client1]))).rejects.toThrow(/Only the mentor/);
    const r = await as(U.mentorA, (q) => q("update public.client_profiles set status = 'needs_check_in' where client_id = $1 returning status", [U.client1]));
    expect(r.rows[0]?.status).toBe("needs_check_in");
  });

  it("AI processing can only be enabled with recorded consent", async () => {
    await expect(as(U.client1, (q) => q("update public.client_profiles set ai_processing_enabled = true where client_id = $1", [U.client1]))).rejects.toThrow(/consent/);
    const r = await as(U.client1, async (q) => {
      await q("insert into public.consent_records (user_id, consent_type, document_version, granted) values ($1,'ai_processing','2026-12',true)", [U.client1]);
      return q("update public.client_profiles set ai_processing_enabled = true where client_id = $1 returning ai_processing_enabled", [U.client1]);
    });
    expect(r.rows[0]?.ai_processing_enabled).toBe(true);
  });

  it("clients never see message drafts and cannot edit message bodies", async () => {
    expect(await count(U.client1, "select * from public.messages")).toBe(1);
    expect(await count(U.mentorA, "select * from public.messages")).toBe(2);
    await expect(as(U.client1, (q) => q("update public.messages set body = 'edited'"))).rejects.toThrow(/Not allowed/);
    const r = await as(U.client1, (q) => q("update public.messages set read_at = now() returning id"));
    expect(r.rows).toHaveLength(1);
  });

  it("only the mentor can acknowledge a check-in request", async () => {
    await expect(as(U.client1, (q) => q("update public.daily_checkins set mentor_acknowledged_at = now() where client_id = $1", [U.client1]))).rejects.toThrow(/Only the mentor/);
    const r = await as(U.mentorA, (q) => q("update public.daily_checkins set mentor_acknowledged_at = now() returning id"));
    expect(r.rows).toHaveLength(1);
  });

  it("prevents double-booking a mentor", async () => {
    await expect(
      as(U.mentorA, async (q) => {
        await q("insert into public.appointments (mentor_id, client_id, kind, starts_at, ends_at) values ($1,$2,'mentorship','2026-12-20 18:00Z','2026-12-20 18:45Z')", [U.mentorA, U.client1]);
        await q("insert into public.appointments (mentor_id, client_id, kind, starts_at, ends_at) values ($1,$2,'mentorship','2026-12-20 18:30Z','2026-12-20 19:15Z')", [U.mentorA, U.client1]);
      }),
    ).rejects.toThrow(/appointments_no_double_booking/);
  });

  it("audit log: writable through the function only, readable by the administrator only", async () => {
    await as(U.mentorA, (q) => q("select public.write_audit_log('test','x',null,$1,'{}')", [U.client1]));
    await expect(as(U.mentorA, (q) => q("insert into public.audit_logs (action, entity_type) values ('x','y')"))).rejects.toThrow(/row-level security/);
    expect(await count(U.client1, "select * from public.audit_logs")).toBe(0);
    const r = await as(U.admin, async (q) => {
      await q("select public.write_audit_log('test','x',null,null,'{}')");
      return q("select actor_id from public.audit_logs");
    });
    expect(r.rows.at(-1)?.actor_id).toBe(U.admin);
  });

  it("every table in public has RLS enabled", async () => {
    const r = await db.query("select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname='public' and relkind='r' and not relrowsecurity");
    expect(r.rows).toEqual([]);
  });

  describe("onboarding", () => {
    // Mentor A works Mon–Fri 09:00–17:00 Pacific, 45-min sessions, 15-min buffer.
    // A Tuesday 10:00 Pacific at least a few days ahead, computed in SQL so the test never goes stale.
    const NEXT_TUE_10 = `(date_trunc('week', (now() at time zone 'America/Los_Angeles')) + interval '8 days 10 hours') at time zone 'America/Los_Angeles'`;
    const reqConsents = ["coaching_agreement", "privacy_policy", "coaching_scope", "communication_boundaries"];
    const allStepsButProgram = `jsonb_build_object('account',now(),'agreement',now(),'privacy',now(),'scope',now(),'personal',now(),'fitness',now(),'goals',now(),'training',now(),'sessions',now())`;

    beforeAll(async () => {
      await db.query(`insert into public.mentor_settings (mentor_id, timezone, working_days, unavailable_days, workday_start, workday_end)
        values ($1,'America/Los_Angeles','{1,2,3,4,5}','{6}','09:00','17:00') on conflict (mentor_id) do update set working_days = excluded.working_days, workday_start = excluded.workday_start, workday_end = excluded.workday_end`, [U.mentorA]);
      await db.query(`insert into public.client_onboarding (client_id, steps) values ($1, '{"account":"2026-12-14"}'), ($2, '{"account":"2026-12-14"}') on conflict (client_id) do nothing`, [U.client1, U.client2]);
    });

    it("clients read and update only their own onboarding, and cannot mark it complete", async () => {
      expect(await count(U.client1, "select * from public.client_onboarding")).toBe(1);
      const other = await as(U.client1, (q) => q("update public.client_onboarding set responses = '{\"x\":1}' where client_id = $1 returning client_id", [U.client2]));
      expect(other.rows).toHaveLength(0);
      const own = await as(U.client1, (q) => q("update public.client_onboarding set steps = steps || '{\"agreement\":\"x\"}', responses = '{\"personal\":{}}' where client_id = $1 returning client_id", [U.client1]));
      expect(own.rows).toHaveLength(1);
      await expect(as(U.client1, (q) => q("update public.client_onboarding set completed_at = now() where client_id = $1", [U.client1]))).rejects.toThrow(/Only your mentor/);
      expect(await count(U.mentorA, "select * from public.client_onboarding where client_id = $1", [U.client1])).toBe(1);
      expect(await count(U.mentorA, "select * from public.client_onboarding where client_id = $1", [U.client2])).toBe(0);
    });

    it("the client's coach can fill in intake answers after onboarding is complete; other mentors can't", async () => {
      const upd = "update public.client_onboarding set responses = responses || '{\"anchors\":{\"wakeTime\":\"05:00\"}}' where client_id = $1 returning client_id";
      const mine = await as(U.mentorA, async (q) => {
        await q("reset role");
        await q("update public.client_onboarding set completed_at = now() where client_id = $1", [U.client1]);
        await q("set local role authenticated");
        return q(upd, [U.client1]);
      });
      expect(mine.rows).toHaveLength(1);
      const theirs = await as(U.mentorB, (q) => q(upd, [U.client1]));
      expect(theirs.rows).toHaveLength(0);
    });

    it("completion requires every step and the four consents, then notifies the assigned mentor", async () => {
      await expect(as(U.client1, (q) => q("select public.complete_onboarding()"))).rejects.toThrow(/Finish every step/);
      await expect(as(U.client1, async (q) => {
        await q(`update public.client_onboarding set steps = ${allStepsButProgram} where client_id = $1`, [U.client1]);
        return q("select public.complete_onboarding()");
      })).rejects.toThrow(/required agreements/);
      const result = await as(U.client1, async (q) => {
        await q(`update public.client_onboarding set steps = ${allStepsButProgram} where client_id = $1`, [U.client1]);
        for (const t of reqConsents) await q("insert into public.consent_records (user_id, consent_type, document_version, granted, source) values ($1,$2,'v1',true,'onboarding')", [U.client1, t]);
        await q("select public.complete_onboarding()");
        const o = await q("select completed_at, steps ? 'program' as program from public.client_onboarding where client_id = $1", [U.client1]);
        // After completion the client can no longer edit it.
        let locked = false;
        try { await q("savepoint s"); await q("update public.client_onboarding set responses = '{}' where client_id = $1", [U.client1]); } catch { locked = true; await q("rollback to savepoint s"); }
        await q("reset role");
        const task = await q("select mentor_id, show_in_priorities from public.mentor_tasks where client_id = $1 and title like 'Review %onboarding'", [U.client1]);
        const note = await q("select user_id from public.notifications where kind = 'onboarding_complete'");
        return { o: o.rows[0], locked, task: task.rows, note: note.rows };
      });
      expect(result.o).toMatchObject({ program: true });
      expect(result.o!.completed_at).toBeTruthy();
      expect(result.locked).toBe(true);
      expect(result.task).toEqual([{ mentor_id: U.mentorA, show_in_priorities: true }]);
      expect(result.note).toEqual([{ user_id: U.mentorA }]);
    });

    it("a client sees their mentor's busy times only as ranges, and never another mentor's", async () => {
      await db.query(`insert into public.appointments (mentor_id, client_id, kind, starts_at, ends_at) values
        ($1,$2,'mentorship', ${NEXT_TUE_10} + interval '7 days', ${NEXT_TUE_10} + interval '7 days 45 minutes'),
        ($3,$4,'follow_up', ${NEXT_TUE_10}, ${NEXT_TUE_10} + interval '45 minutes')`, [U.mentorA, U.client1, U.mentorB, U.client2]);
      const busy = await as(U.client2, (q) => q("select * from public.my_mentor_busy_times(now(), now() + interval '60 days')"));
      expect(busy.rows).toHaveLength(1); // only mentor B's own slot
      expect(Object.keys(busy.rows[0]!)).toEqual(["starts_at", "ends_at"]);
      expect(await count(U.client2, "select * from public.appointments where mentor_id = $1", [U.mentorA])).toBe(0);
      await expect(as(null, (q) => q("select * from public.my_mentor_busy_times(now(), now() + interval '1 day')"))).rejects.toThrow(/permission denied/);
    });

    it("booking enforces working hours, weekly cadence, buffer and conflicts", async () => {
      const book = (starts: string) => as(U.client2, (q) => q(`select public.book_onboarding_sessions(array[${starts}]::timestamptz[]) as n`));
      // Mentor B has default settings (Mon–Fri 07:00–17:30). Saturday is unavailable.
      await expect(book(`${NEXT_TUE_10} + interval '4 days'`)).rejects.toThrow(/not available/);
      // 17:00 + 45 min runs past 17:30.
      await expect(book(`${NEXT_TUE_10} + interval '7 hours'`)).rejects.toThrow(/not available/);
      // Not weekly.
      await expect(book(`${NEXT_TUE_10} + interval '2 hours', ${NEXT_TUE_10} + interval '8 days 2 hours'`)).rejects.toThrow(/weekly/);
      // Within the 15-minute buffer of mentor B's 10:00 session (ends 10:45).
      await expect(book(`${NEXT_TUE_10} + interval '45 minutes'`)).rejects.toThrow(/just taken/);
      const ok = await book(`${NEXT_TUE_10} + interval '2 hours', ${NEXT_TUE_10} + interval '7 days 2 hours'`);
      expect(ok.rows[0]).toEqual({ n: 2 });
      // Clients can't book outside onboarding: client1 completed theirs in an earlier (rolled back) test, so mark it done here.
      await db.query("update public.client_onboarding set completed_at = now() where client_id = $1", [U.client1]);
      await expect(as(U.client1, (q) => q(`select public.book_onboarding_sessions(array[${NEXT_TUE_10} + interval '3 hours']::timestamptz[])`))).rejects.toThrow(/only available during onboarding/);
      await db.query("update public.client_onboarding set completed_at = null where client_id = $1", [U.client1]);
    });

    it("clients still cannot insert appointments or mentor tasks directly", async () => {
      await expect(as(U.client1, (q) => q(`insert into public.appointments (mentor_id, client_id, kind, starts_at, ends_at) values ($1,$2,'mentorship', now() + interval '2 days', now() + interval '2 days 45 minutes')`, [U.mentorA, U.client1]))).rejects.toThrow(/row-level security/);
      await expect(as(U.client1, (q) => q(`insert into public.mentor_tasks (mentor_id, client_id, title) values ($1,$2,'x task')`, [U.mentorA, U.client1]))).rejects.toThrow(/row-level security/);
    });
  });

  describe("self-assessments", () => {
    const SCORES = "mental_wellbeing = 6, physical_fitness = 6, nutrition_habits = 6, personal_discipline = 6, professional_fulfillment = 6, work_life_balance = 6, self_confidence = 6, personal_direction = 6";
    let week4 = "";
    let week8 = "";

    beforeAll(async () => {
      const prog = await db.query(`insert into public.coaching_programs (slug, name) values ('rls-test', 'RLS test') on conflict (slug) do update set name = excluded.name returning id`);
      const e = await db.query(`insert into public.program_enrollments (client_id, program_id, mentor_id, start_date, end_date, status)
        values ($1, $2, $3, current_date - 30, current_date + 26, 'active') returning id`, [U.client1, prog.rows[0].id, U.mentorA]);
      const r = await db.query(`insert into public.client_assessments (client_id, enrollment_id, kind, due_date) values
        ($1,$2,'week_4', current_date - 6), ($1,$2,'week_8', current_date + 24) returning id, kind`, [U.client1, e.rows[0].id]);
      week4 = r.rows.find((x) => x.kind === "week_4").id;
      week8 = r.rows.find((x) => x.kind === "week_8").id;
    });

    it("clients cannot create or reschedule assessments", async () => {
      await expect(as(U.client1, (q) => q("insert into public.client_assessments (client_id, kind, due_date) values ($1, 'custom', current_date)", [U.client1]))).rejects.toThrow(/scheduled by your mentor/);
      await expect(as(U.client1, (q) => q("update public.client_assessments set due_date = current_date + 60 where id = $1", [week4]))).rejects.toThrow(/Only your mentor/);
    });

    it("clients submit once, with all eight ratings, only when open, and can't back-date", async () => {
      await expect(as(U.client1, (q) => q("update public.client_assessments set mental_wellbeing = 5 where id = $1", [week4]))).rejects.toThrow(/all eight ratings/);
      await expect(as(U.client1, (q) => q("update public.client_assessments set mental_wellbeing = 5, completed_at = now() where id = $1", [week4]))).rejects.toThrow(/complete_has_scores/);
      await expect(as(U.client1, (q) => q(`update public.client_assessments set ${SCORES}, completed_at = now() where id = $1`, [week8]))).rejects.toThrow(/opens 3 days/);
      const r = await as(U.client1, async (q) => {
        const done = await q(`update public.client_assessments set ${SCORES}, completed_at = '2020-01-01' where id = $1 returning extract(year from completed_at)::int as y`, [week4]);
        let again = "";
        try { await q("savepoint s"); await q("update public.client_assessments set self_confidence = 10 where id = $1", [week4]); } catch (e) { again = (e as Error).message; await q("rollback to savepoint s"); }
        return { y: done.rows[0]!.y, again };
      });
      expect(r.y).toBeGreaterThanOrEqual(2026);
      expect(r.again).toMatch(/already been submitted/);
    });

    it("other clients can't see or submit someone else's assessment; the coach can, and can reschedule", async () => {
      expect(await count(U.client2, "select * from public.client_assessments where id = $1", [week4])).toBe(0);
      const other = await as(U.client2, (q) => q(`update public.client_assessments set ${SCORES}, completed_at = now() where id = $1 returning id`, [week4]));
      expect(other.rows).toHaveLength(0);
      expect(await count(U.mentorB, "select * from public.client_assessments where id = $1", [week4])).toBe(0);
      const coach = await as(U.mentorA, (q) => q(`update public.client_assessments set due_date = current_date + 30, ${SCORES}, completed_at = now() where id = $1 returning id`, [week8]));
      expect(coach.rows).toHaveLength(1);
    });

    it("completing onboarding schedules baseline, week 4 and week 8", async () => {
      const rows = await as(U.mentorA, async (q) => {
        await q("delete from public.client_assessments where client_id = $1", [U.client1]);
        await q("update public.client_onboarding set completed_at = null where client_id = $1", [U.client1]);
        await q("update public.client_onboarding set completed_at = now() where client_id = $1", [U.client1]);
        return q("select kind, due_date - (current_date - 30) as offset_days from public.client_assessments where client_id = $1 order by due_date", [U.client1]);
      });
      expect(rows.rows).toEqual([{ kind: "onboarding", offset_days: 0 }, { kind: "week_4", offset_days: 24 }, { kind: "week_8", offset_days: 54 }]);
    });
  });
  describe("program builder", () => {
    let tmpl = "";
    let e1 = "";
    let e2 = "";

    beforeAll(async () => {
      const t = await db.query(`insert into public.program_templates (name, duration_weeks) values ('RLS template', 8) returning id`);
      tmpl = t.rows[0].id;
      await db.query(`insert into public.program_weeks (template_id, week_number, title) values ($1, 1, 'Week one')`, [tmpl]);
      const prog = await db.query(`insert into public.coaching_programs (slug, name) values ('rls-test', 'RLS test') on conflict (slug) do update set name = excluded.name returning id`);
      const enrol = async (client: string, mentor: string) => {
        const found = await db.query("select id from public.program_enrollments where client_id = $1 and status = 'active'", [client]);
        if (found.rows[0]) return found.rows[0].id as string;
        const r = await db.query(`insert into public.program_enrollments (client_id, program_id, mentor_id, start_date, end_date, status)
          values ($1, $2, $3, current_date - 10, current_date + 46, 'active') returning id`, [client, prog.rows[0].id, mentor]);
        return r.rows[0].id as string;
      };
      e1 = await enrol(U.client1, U.mentorA);
      e2 = await enrol(U.client2, U.mentorB);
      await db.query(`insert into public.enrollment_weeks (enrollment_id, client_id, week_number, title, content, mentor_notes)
        values ($1, $2, 1, 'Foundation', '[{"id":"a1","kind":"action_item","title":"Plan the week"}]', 'private coach note')`, [e1, U.client1]);
    });

    it("only the administrator can edit the master template", async () => {
      const mentor = await as(U.mentorA, (q) => q("update public.program_weeks set title = 'x' where template_id = $1 returning id", [tmpl]));
      expect(mentor.rows).toHaveLength(0);
      await expect(as(U.mentorA, (q) => q("insert into public.program_weeks (template_id, week_number, title) values ($1, 2, 'x')", [tmpl]))).rejects.toThrow(/row-level security/);
      const admin = await as(U.admin, (q) => q("update public.program_weeks set title = 'Edited' where template_id = $1 returning id", [tmpl]));
      expect(admin.rows).toHaveLength(1);
    });

    it("clients read their week content through my_program_weeks, never the private mentor notes", async () => {
      expect(await count(U.client1, "select * from public.enrollment_weeks where enrollment_id = $1", [e1])).toBe(0);
      const r = await as(U.client1, (q) => q("select * from public.my_program_weeks()"));
      const mine = r.rows.filter((w) => w.enrollment_id === e1);
      expect(mine).toHaveLength(1);
      expect(mine[0]).not.toHaveProperty("mentor_notes");
      expect(JSON.stringify(mine[0].content)).toContain("Plan the week");
      const other = await as(U.client2, (q) => q("select * from public.my_program_weeks()"));
      expect(other.rows.filter((w) => w.enrollment_id === e1)).toHaveLength(0);
      expect(await count(U.mentorB, "select * from public.enrollment_weeks where enrollment_id = $1", [e1])).toBe(0);
      expect(await count(U.mentorA, "select mentor_notes from public.enrollment_weeks where enrollment_id = $1", [e1])).toBe(1);
    });

    it("week content is bounded and client_id must match the enrollment", async () => {
      const big = JSON.stringify(Array.from({ length: 21 }, (_, n) => ({ id: `i${n}`, kind: "lesson", title: "x" })));
      await expect(as(U.mentorA, (q) => q("update public.enrollment_weeks set content = $2::jsonb where enrollment_id = $1", [e1, big]))).rejects.toThrow(/content_array/);
      await expect(as(U.mentorA, (q) => q("insert into public.enrollment_weeks (enrollment_id, client_id, week_number, title) values ($1, $2, 2, 'x')", [e1, U.client2]))).rejects.toThrow();
    });

    it("clients check off only their own items; other clients and mentors can't touch them", async () => {
      const ok = await as(U.client1, async (q) => {
        await q("insert into public.week_item_completions (client_id, enrollment_id, week_number, item_id) values ($1, $2, 1, 'a1')", [U.client1, e1]);
        return (await q("delete from public.week_item_completions where enrollment_id = $1 returning id", [e1])).rows.length;
      });
      expect(ok).toBe(1);
      await expect(as(U.client2, (q) => q("insert into public.week_item_completions (client_id, enrollment_id, week_number, item_id) values ($1, $2, 1, 'a1')", [U.client1, e1]))).rejects.toThrow(/row-level security/);
      await expect(as(U.client2, (q) => q("insert into public.week_item_completions (client_id, enrollment_id, week_number, item_id) values ($1, $2, 1, 'a1')", [U.client2, e1]))).rejects.toThrow(/match the enrollment/);
      await expect(as(U.client1, (q) => q("insert into public.week_item_completions (client_id, enrollment_id, week_number, item_id) values ($1, $2, 1, 'bad id;')", [U.client1, e1]))).rejects.toThrow(/check/);
      await db.query("insert into public.week_item_completions (client_id, enrollment_id, week_number, item_id) values ($1, $2, 1, 'a1')", [U.client1, e1]);
      expect(await count(U.client2, "select * from public.week_item_completions where enrollment_id = $1", [e1])).toBe(0);
      expect(await count(U.mentorB, "select * from public.week_item_completions where enrollment_id = $1", [e1])).toBe(0);
      expect(await count(U.mentorA, "select * from public.week_item_completions where enrollment_id = $1", [e1])).toBe(1);
      void e2;
    });
  });
  it("API roles: signed-in users can't TRUNCATE (RLS doesn't cover it) and anon has no table access", async () => {
    const r = await db.query(`select count(*)::int as n from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
        and (has_table_privilege('authenticated', c.oid, 'TRUNCATE') or has_table_privilege('anon', c.oid, 'SELECT')
          or not has_table_privilege('authenticated', c.oid, 'SELECT'))`);
    expect(r.rows[0].n).toBe(0);
  });
  describe("public enrollment", () => {
    const NEW = "10000000-0000-4000-8000-000000000099";
    let weeklyPlan = "";
    let fullPlan = "";
    let app = "";

    beforeAll(async () => {
      await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, 'new@test.local', '{}') on conflict do nothing", [NEW]);
      const t = await db.query(`insert into public.program_templates (name, duration_weeks, is_default) values ('Enroll template', 8, false) returning id`);
      await db.query(`insert into public.program_weeks (template_id, week_number, title, content) select $1, n, 'Week ' || n, '[]' from generate_series(1, 8) n`, [t.rows[0].id]);
      const prog = await db.query(`insert into public.coaching_programs (slug, name, template_id) values ('enroll-test', 'Enroll test', $1) returning id`, [t.rows[0].id]);
      const prod = await db.query(`insert into public.products (sku, name, kind, program_id) values ('enroll-test', 'Mentorship', 'mentorship', $1) returning id`, [prog.rows[0].id]);
      const plans = await db.query(`insert into public.payment_plans (product_id, name, kind, total_amount_cents, installment_count, installment_amount_cents, billing_interval) values
        ($1, 'Eight weekly payments', 'installments', 220000, 8, 27500, 'week'), ($1, 'Paid in full', 'one_time', 200000, 1, 200000, null) returning id, kind`, [prod.rows[0].id]);
      weeklyPlan = plans.rows.find((r) => r.kind === "installments").id;
      fullPlan = plans.rows.find((r) => r.kind === "one_time").id;
      const lead = await db.query(`insert into public.leads (full_name, email, stage) values ('New Person', 'new@test.local', 'payment_pending') returning id`);
      const a = await db.query(`insert into public.enrollment_applications (lead_id, payment_plan_id, full_name, email, timezone, answers, terms_accepted_at)
        values ($1, $2, 'New Person', 'new@test.local', 'America/Chicago', '{"personal":{"occupation":"Owner, HVAC company","isBusinessOwner":true,"whyNow":"Ready"},"fitness":{"activityLevel":"light"}}', now()) returning id`,
        [lead.rows[0].id, weeklyPlan]);
      app = a.rows[0].id;
    });

    it("applications are visible to the administrator only, and nobody signed in can write them", async () => {
      expect(await count(U.admin, "select * from public.enrollment_applications where id = $1", [app])).toBe(1);
      expect(await count(U.mentorA, "select * from public.enrollment_applications where id = $1", [app])).toBe(0);
      expect(await count(U.client1, "select * from public.enrollment_applications where id = $1", [app])).toBe(0);
      await expect(count(null, "select * from public.enrollment_applications")).rejects.toThrow(/permission denied/);
      await expect(as(U.client1, (q) => q(`insert into public.enrollment_applications (payment_plan_id, full_name, email, terms_accepted_at) values ($1, 'x', 'x@y.zz', now())`, [fullPlan]))).rejects.toThrow(/row-level security/);
    });

    it("only the server (service role) can provision or record payments", async () => {
      for (const uid of [U.client1, U.mentorA, U.admin]) {
        await expect(as(uid, (q) => q("select public.provision_enrollment($1, $2, now(), 27500, 'pi_x', 'cs_x', 'sub_x', 'in_x')", [app, NEW]))).rejects.toThrow(/permission denied/);
        await expect(as(uid, (q) => q("select * from public.record_installment_payment('sub_x', 'in_y', 27500, now(), 'pi_y')"))).rejects.toThrow(/permission denied/);
        await expect(as(uid, (q) => q("select public.claim_stripe_event('evt_x', 'x', false)"))).rejects.toThrow(/permission denied/);
      }
    });

    it("provisioning creates the whole client setup once, and stops installments at the agreed count", async () => {
      const r = await asService(async (q) => {
        const id = (await q("select public.provision_enrollment($1, $2, '2026-12-16 18:00+00', 27500, 'pi_1', 'cs_1', 'sub_1', 'in_1') as id", [app, NEW])).rows[0].id;
        const again = (await q("select public.provision_enrollment($1, $2, '2026-12-16 18:00+00', 27500, 'pi_1', 'cs_1', 'sub_1', 'in_1') as id", [app, NEW])).rows[0].id;
        const one = async (sql: string) => (await q(sql, [NEW])).rows[0];
        const out = {
          same: id === again,
          role: await one("select count(*)::int n from public.user_roles where user_id = $1 and role = 'client'"),
          enrollment: await one("select start_date::text, end_date::text, status, extract(isodow from start_date)::int dow from public.program_enrollments where client_id = $1"),
          weeks: await one("select count(*)::int n from public.enrollment_weeks where client_id = $1"),
          onboarding: await one("select steps ? 'account' as account, responses #>> '{personal,occupation}' as occupation, completed_at from public.client_onboarding where client_id = $1"),
          payments: (await q("select installment_number n, status from public.payments where client_id = $1 order by installment_number", [NEW])).rows,
          sub: await one("select installments_paid, installments_total, status from public.subscriptions where client_id = $1"),
          lead: await one("select stage from public.leads where converted_client_id = $1"),
          task: await one("select count(*)::int n from public.mentor_tasks where client_id = $1 and show_in_priorities"),
          assigned: await one("select count(*)::int n from public.mentor_client_assignments where client_id = $1 and ended_at is null"),
          profile: await one("select occupation, is_business_owner from public.client_profiles where client_id = $1"),
        };
        // Installments 2..8 arrive as paid invoices; a repeated invoice event changes nothing.
        let last: Record<string, unknown> = {};
        for (let n = 2; n <= 8; n++) {
          last = (await q("select * from public.record_installment_payment('sub_1', $1, 27500, now(), $2)", [`in_${n}`, `pi_${n}`])).rows[0];
          if (n === 4) last = (await q("select * from public.record_installment_payment('sub_1', 'in_4', 27500, now(), 'pi_4')")).rows[0];
        }
        const paid = (await q("select count(*)::int n from public.payments where client_id = $1 and status = 'succeeded'", [NEW])).rows[0].n;
        return { ...out, last, paid };
      });
      expect(r.same).toBe(true);
      expect(r.role.n).toBe(1);
      expect(r.enrollment).toMatchObject({ status: "active", dow: 1, start_date: "2026-12-21", end_date: "2027-02-15" });
      expect(r.weeks.n).toBe(8);
      expect(r.onboarding).toMatchObject({ account: true, occupation: "Owner, HVAC company", completed_at: null });
      expect(r.payments).toHaveLength(8);
      expect(r.payments[0].status).toBe("succeeded");
      expect(r.payments.slice(1).every((p) => p.status === "scheduled")).toBe(true);
      expect(r.sub).toMatchObject({ installments_paid: 1, installments_total: 8, status: "active" });
      expect(r.lead.stage).toBe("enrolled");
      expect(r.task.n).toBe(1);
      expect(r.assigned.n).toBe(1);
      expect(r.profile).toMatchObject({ occupation: "Owner, HVAC company", is_business_owner: true });
      expect(r.last).toMatchObject({ paid: 8, total: 8 });
      expect(r.paid).toBe(8);
    });

    it("a failed installment is recorded and raises one mentor priority; a later success clears past_due", async () => {
      const r = await asService(async (q) => {
        await q("select public.provision_enrollment($1, $2, now(), 27500, 'pi_1', 'cs_1', 'sub_1', 'in_1')", [app, NEW]);
        await q("select public.record_installment_failure('sub_1', 'in_2', 'Your card was declined.')");
        await q("select public.record_installment_failure('sub_1', 'in_2', 'Your card was declined.')");
        const failed = (await q("select installment_number n, failure_reason from public.payments where client_id = $1 and status = 'failed'", [NEW])).rows;
        const tasks = (await q("select count(*)::int n from public.mentor_tasks where client_id = $1 and title like 'Payment failed:%'", [NEW])).rows[0].n;
        const past = (await q("select status from public.subscriptions where client_id = $1", [NEW])).rows[0].status;
        const retry = (await q("select * from public.record_installment_payment('sub_1', 'in_2', 27500, now(), 'pi_2b')")).rows[0];
        const after = (await q("select status from public.subscriptions where client_id = $1", [NEW])).rows[0].status;
        const third = (await q("select installment_number n, status from public.payments where client_id = $1 and installment_number = 3", [NEW])).rows[0];
        return { failed, tasks, past, retry, after, third };
      });
      expect(r.failed).toEqual([{ n: 2, failure_reason: "Your card was declined." }]);
      expect(r.tasks).toBe(1);
      expect(r.past).toBe("past_due");
      expect(r.retry).toMatchObject({ paid: 2, total: 8 });
      expect(r.after).toBe("active");
      expect(r.third).toEqual({ n: 3, status: "scheduled" });
    });

    it("webhook events are claimed once; a failed one can be retried", async () => {
      const r = await asService(async (q) => {
        const first = (await q("select public.claim_stripe_event('evt_1', 'checkout.session.completed', false) as ok")).rows[0].ok;
        const dup = (await q("select public.claim_stripe_event('evt_1', 'checkout.session.completed', false) as ok")).rows[0].ok;
        await q("select public.finish_stripe_event('evt_1', 'failed', 'boom')");
        const retry = (await q("select public.claim_stripe_event('evt_1', 'checkout.session.completed', false) as ok")).rows[0].ok;
        return { first, dup, retry };
      });
      expect(r).toEqual({ first: true, dup: false, retry: true });
    });

    it("refunds are tracked against the payment", async () => {
      const r = await asService(async (q) => {
        await q("update public.enrollment_applications set payment_plan_id = $2 where id = $1", [app, fullPlan]);
        await q("select public.provision_enrollment($1, $2, now(), 200000, 'pi_full', 'cs_full', null, null)", [app, NEW]);
        await q("select public.record_refund('pi_full', 50000)");
        const part = (await q("select status, refunded_amount_cents from public.payments where stripe_payment_intent_id = 'pi_full'")).rows[0];
        await q("select public.record_refund('pi_full', 200000)");
        const full = (await q("select status from public.payments where stripe_payment_intent_id = 'pi_full'")).rows[0];
        return { part, full };
      });
      expect(r.part).toEqual({ status: "partially_refunded", refunded_amount_cents: 50000 });
      expect(r.full.status).toBe("refunded");
    });

    it("a discount that covers the whole first payment still provisions the client ($0 payment)", async () => {
      const r = await asService(async (q) => {
        await q("select public.provision_enrollment($1, $2, now(), 0, 'pi_zero', 'cs_zero', 'sub_zero', 'in_zero')", [app, NEW]);
        return (await q("select amount_cents, status from public.payments where client_id = $1 and installment_number = 1", [NEW])).rows[0];
      });
      expect(r).toEqual({ amount_cents: 0, status: "succeeded" });
    });

    it("a preferred coach on the application becomes the mentor; an unknown one falls back to the default", async () => {
      const provision = (coach: string | null) => asService(async (q) => {
        await q("reset role");
        await q("insert into public.public_coaches (slug, mentor_id, display_name) values ('test-coach', $1, 'Mentor B') on conflict do nothing", [U.mentorB]);
        if (coach) await q("update public.enrollment_applications set answers = answers || jsonb_build_object('preferredCoach', $2::text) where id = $1", [app, coach]);
        await q("set local role service_role");
        const enr = (await q("select public.provision_enrollment($1, $2, now(), 27500, 'pi_c', 'cs_c', 'sub_c', 'in_c') as id", [app, NEW])).rows[0].id;
        const mentor = (await q("select mentor_id from public.program_enrollments where id = $1", [enr])).rows[0].mentor_id;
        const assigned = (await q("select mentor_id from public.mentor_client_assignments where client_id = $1 and ended_at is null", [NEW])).rows;
        const task = (await q("select mentor_id from public.mentor_tasks where client_id = $1 and title like 'Welcome%'", [NEW])).rows;
        return { mentor, assigned, task };
      });
      const picked = await provision("test-coach");
      expect(picked).toEqual({ mentor: U.mentorB, assigned: [{ mentor_id: U.mentorB }], task: [{ mentor_id: U.mentorB }] });
      const none = await provision(null);
      const unknown = await provision("nobody");
      expect(unknown.mentor).toBe(none.mentor);
      expect(none.mentor).not.toBeNull();
    });
  });

  describe("community group chat", () => {
    // Joins persist (outside the rolled-back helper) so later tests see members.
    beforeAll(async () => {
      for (const [uid, name] of [[U.client1, "Client One"], [U.client2, "Client Two"], [U.mentorA, "Coach A"]] as const) {
        await db.query("begin");
        await db.query("set local role authenticated");
        await db.query("select set_config('request.jwt.claim.sub', $1, true)", [uid]);
        await db.query("select public.join_community($1, 'v1')", [name]);
        await db.query("commit");
      }
    });
    const post = async (uid: string, body: string) => {
      await db.query("begin");
      await db.query("set local role authenticated");
      await db.query("select set_config('request.jwt.claim.sub', $1, true)", [uid]);
      const r = await db.query("insert into public.community_messages (author_id, body) values ($1, $2) returning id", [uid, body]);
      await db.query("commit");
      return r.rows[0].id as string;
    };

    it("non-members and signed-out visitors can't read the room; members only see display names", async () => {
      const id = await post(U.client1, "Hit my third workout this week");
      expect(await count(U.client2, "select * from public.community_messages where id = $1", [id])).toBe(1);
      expect(await count(U.mentorB, "select * from public.community_messages where id = $1", [id])).toBe(1); // staff may moderate
      await expect(count(null, "select * from public.community_messages")).rejects.toThrow(/permission denied/);
      // A client who hasn't joined sees nothing (simulate by removing client2's membership in this transaction).
      const hidden = await as(U.client2, async (q) => {
        await q("set local role postgres");
        await q("delete from public.community_members where user_id = $1", [U.client2]);
        await q("set local role authenticated");
        return (await q("select * from public.community_messages")).rows.length;
      });
      expect(hidden).toBe(0);
      // Joining exposes a display name, never the other client's private data.
      const cols = await as(U.client2, async (q) => Object.keys((await q("select * from public.community_members where user_id = $1", [U.client1])).rows[0] ?? {}));
      expect(cols).toContain("display_name");
      expect(await count(U.client2, "select * from public.client_profiles where client_id = $1", [U.client1])).toBe(0);
      expect(await count(U.client2, "select * from public.goals where client_id = $1", [U.client1])).toBe(0);
    });

    it("members post only as themselves, can't backdate, and can't edit messages", async () => {
      await expect(as(U.client2, (q) => q("insert into public.community_messages (author_id, body) values ($1, 'fake')", [U.client1]))).rejects.toThrow(/row-level security/);
      const created = await as(U.client2, async (q) => (await q("insert into public.community_messages (author_id, body, created_at) values ($1, 'hi', '2020-01-01') returning created_at", [U.client2])).rows[0].created_at as Date);
      expect(new Date(created).getFullYear()).toBeGreaterThan(2020);
      const id = await post(U.client1, "Original");
      const changed = await as(U.client1, async (q) => (await q("update public.community_messages set body = 'edited' where id = $1 returning id", [id])).rows.length);
      expect(changed).toBe(0);
      await expect(as(U.client2, (q) => q("insert into public.community_messages (author_id, photo_path) values ($1, $2)", [U.client2, `${U.client1}/00000000-0000-4000-8000-000000000abc.jpg`]))).rejects.toThrow(/check constraint/);
    });

    it("authors delete their own messages; other clients can't; staff can (and it's audited)", async () => {
      const id = await post(U.client1, "Delete me");
      await expect(as(U.client2, (q) => q("select public.delete_community_message($1)", [id]))).rejects.toThrow(/not permitted/);
      expect(await as(U.client1, async (q) => { await q("select public.delete_community_message($1)", [id]); return (await q("select * from public.community_messages where id = $1", [id])).rows.length; })).toBe(0);
      const id2 = await post(U.client2, "Off-topic");
      const audited = await as(U.mentorA, async (q) => {
        await q("select public.delete_community_message($1)", [id2]);
        await q("set local role postgres");
        return (await q("select * from public.audit_logs where action = 'community.message_removed' and entity_id = $1", [id2])).rows.length;
      });
      expect(audited).toBe(1);
    });

    it("reactions are one per person and only your own; reports reach the administrator", async () => {
      const id = await post(U.client1, "PR on deadlift");
      await as(U.client2, async (q) => {
        await q("insert into public.community_reactions (message_id, user_id, kind) values ($1, $2, 'fire')", [id, U.client2]);
        await q("update public.community_reactions set kind = 'muscle' where message_id = $1 and user_id = $2", [id, U.client2]);
        await expect(q("insert into public.community_reactions (message_id, user_id, kind) values ($1, $2, 'heart')", [id, U.client2])).rejects.toThrow(/duplicate key/);
      });
      await expect(as(U.client2, (q) => q("insert into public.community_reactions (message_id, user_id, kind) values ($1, $2, 'heart')", [id, U.client1]))).rejects.toThrow(/row-level security/);
      const r = await as(U.client2, async (q) => {
        await q("select public.report_community_message($1, 'Not encouraging')", [id]);
        await q("select public.report_community_message($1, 'again')", [id]); // idempotent
        const mine = (await q("select * from public.community_reports where message_id = $1", [id])).rows.length;
        await q("set local role postgres");
        const tasks = (await q("select * from public.mentor_tasks where mentor_id = $1 and title = 'Review a reported group chat message'", [U.admin])).rows.length;
        return { mine, tasks };
      });
      expect(r).toEqual({ mine: 1, tasks: 1 });
      expect(await count(U.client1, "select * from public.community_reports where message_id = $1", [id])).toBe(0); // the author can't see who reported
    });

    it("muted members can read but not post; removed members lose access and can't rejoin; clients can't moderate", async () => {
      await expect(as(U.client1, (q) => q("select public.moderate_community_member($1, 'remove')", [U.client2]))).rejects.toThrow(/not permitted/);
      const muted = await as(U.mentorA, async (q) => {
        await q("select public.moderate_community_member($1, 'mute', 24)", [U.client2]);
        await q("select set_config('request.jwt.claim.sub', $1, true)", [U.client2]);
        const canRead = (await q("select * from public.community_messages limit 1")).rows.length;
        let posted = true;
        await q("savepoint s");
        try { await q("insert into public.community_messages (author_id, body) values ($1, 'x')", [U.client2]); } catch { posted = false; }
        await q("rollback to savepoint s");
        return { canRead, posted };
      });
      expect(muted).toEqual({ canRead: 1, posted: false });
      const removed = await as(U.mentorA, async (q) => {
        await q("select public.moderate_community_member($1, 'remove')", [U.client2]);
        await q("select set_config('request.jwt.claim.sub', $1, true)", [U.client2]);
        const canRead = (await q("select * from public.community_messages")).rows.length;
        let rejoined = true;
        await q("savepoint s");
        try { await q("select public.join_community('New Name', 'v1')"); } catch { rejoined = false; }
        await q("rollback to savepoint s");
        return { canRead, rejoined };
      });
      expect(removed).toEqual({ canRead: 0, rejoined: false });
    });

    it("only the administrator can close the room, and a closed room is unreadable", async () => {
      await expect(as(U.mentorA, (q) => q("select public.set_community_open(false)"))).rejects.toThrow(/not permitted/);
      const closed = await as(U.admin, async (q) => {
        await q("select public.set_community_open(false)");
        await q("select set_config('request.jwt.claim.sub', $1, true)", [U.client1]);
        return (await q("select * from public.community_messages")).rows.length;
      });
      expect(closed).toBe(0);
      expect(await as(U.client1, async (q) => (await q("select public.community_unread_count() n")).rows[0].n)).toBeGreaterThanOrEqual(0);
    });
  });
  describe("public contact form", () => {
    type Q = (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
    /** Run one statement that may fail without aborting the surrounding transaction. */
    const tryQ = async (q: Q, sql: string, params?: unknown[]) => {
      await q("savepoint t");
      try { const r = await q(sql, params); await q("release savepoint t"); return r; }
      catch (e) { await q("rollback to savepoint t"); throw e; }
    };
    const send = (q: Q, email: string, msg = "Interested in the mentorship, have a few questions.") =>
      tryQ(q, "select public.submit_contact_message($1, $2, $3, $4, $5)", ["Visitor Example", email, "(206) 555-0100", "mentorship", msg]);

    it("a signed-out visitor can send a message: it becomes a lead and an admin task, nothing else is exposed", async () => {
      await as(null, async (q) => {
        await send(q, "Visitor@Example.test");
        await expect(tryQ(q, "select * from public.leads")).rejects.toThrow(/permission denied/);
        await expect(tryQ(q, "select * from public.mentor_tasks")).rejects.toThrow(/permission denied/);
        await q("reset role");
        const lead = (await q("select * from public.leads where email = 'visitor@example.test'")).rows;
        expect(lead).toHaveLength(1);
        expect(lead[0]).toMatchObject({ stage: "new_lead", referral_source: "Website contact form" });
        const task = (await q("select * from public.mentor_tasks where title like 'Reply to Visitor Example%'")).rows;
        expect(task).toHaveLength(1);
        expect(task[0].mentor_id).toBe(U.admin);
        expect(task[0].notes).toContain("Interested in the mentorship");
        const audit = (await q("select metadata from public.audit_logs where action = 'contact.submitted' order by id desc limit 1")).rows[0];
        expect(JSON.stringify(audit.metadata)).not.toContain("Interested");
      });
    });

    it("validates input and throttles repeats", async () => {
      await as(null, async (q) => {
        await expect(send(q, "not-an-email")).rejects.toThrow(/valid email/);
        await expect(send(q, "ok@example.test", "short")).rejects.toThrow(/10 to 2,000/);
        await expect(tryQ(q, "select public.submit_contact_message('A', 'a@example.test', null, 'spam', 'A long enough message here')")).rejects.toThrow(/choose a topic/);
        await expect(tryQ(q, "select public.submit_contact_message('A', 'a@example.test', 'call me<script>', 'other', 'A long enough message here')")).rejects.toThrow(/phone/);
        await send(q, "repeat@example.test");
        await expect(send(q, "REPEAT@example.test")).rejects.toThrow(/already have your message/);
      });
    });
  });
  describe("apply for mentorship", () => {
    type Q = (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
    const tryQ = async (q: Q, sql: string, params?: unknown[]) => {
      await q("savepoint t");
      try { const r = await q(sql, params); await q("release savepoint t"); return r; }
      catch (e) { await q("rollback to savepoint t"); throw e; }
    };
    const apply = (q: Q, email: string, over: Partial<Record<"phone" | "goal" | "time" | "coach", string>> = {}) =>
      tryQ(q, "select public.submit_mentorship_application($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)",
        ["Applicant Example", email, over.phone ?? "(206) 555-0142", "Contractor", true, over.goal ?? "Get consistent with training and run my crew better.", "Long days", "Instagram", over.time ?? "morning", over.coach ?? null]);

    it("a signed-out visitor can apply: lead valued at the paid-in-full price, follow-up today, call task; no table access", async () => {
      await as(null, async (q) => {
        await apply(q, "Applicant@Example.test");
        await expect(tryQ(q, "select * from public.leads")).rejects.toThrow(/permission denied/);
        await q("reset role");
        const lead = (await q("select * from public.leads where email = 'applicant@example.test'")).rows;
        expect(lead).toHaveLength(1);
        const paidInFull = (await q("select min(pp.total_amount_cents) v from public.payment_plans pp join public.products p on p.id = pp.product_id where p.kind = 'mentorship' and pp.kind = 'one_time' and pp.is_active and not pp.is_custom")).rows[0].v;
        expect(lead[0]).toMatchObject({ stage: "new_lead", referral_source: "Website application", occupation: "Contractor", is_business_owner: true, estimated_value_cents: paidInFull, owner_id: U.admin });
        expect(lead[0].next_follow_up_on).not.toBeNull();
        const act = (await q("select kind, actor_id from public.lead_activities where lead_id = $1", [lead[0].id])).rows;
        expect(act).toEqual([{ kind: "note", actor_id: null }]);
        const task = (await q("select mentor_id, priority from public.mentor_tasks where title = 'Call Applicant Example (mentorship application)'")).rows;
        expect(task).toEqual([{ mentor_id: U.admin, priority: "high" }]);
        const audit = (await q("select metadata from public.audit_logs where action = 'application.submitted' order by id desc limit 1")).rows[0];
        expect(JSON.stringify(audit.metadata)).not.toContain("crew");
      });
    });

    it("validates input and allows one application per email per day", async () => {
      await as(null, async (q) => {
        await expect(apply(q, "nope")).rejects.toThrow(/valid email/);
        await expect(apply(q, "a@example.test", { phone: "" })).rejects.toThrow(/phone number/);
        await expect(apply(q, "a@example.test", { goal: "hi" })).rejects.toThrow(/main goal/);
        await expect(apply(q, "a@example.test", { time: "midnight" })).rejects.toThrow(/best time/);
        await apply(q, "again@example.test");
        await expect(apply(q, "AGAIN@example.test")).rejects.toThrow(/already have your application/);
      });
    });

    it("a preferred coach owns the lead and gets the call task; unknown coaches are refused; visitors can't read the coach list", async () => {
      await as(null, async (q) => {
        await q("reset role");
        await q("insert into public.public_coaches (slug, mentor_id, display_name) values ('test-coach', $1, 'Mentor A') on conflict do nothing", [U.mentorA]);
        await q("set local role anon");
        await expect(apply(q, "coach@example.test", { coach: "nobody" })).rejects.toThrow(/choose a coach/);
        await apply(q, "coach@example.test", { coach: "Test-Coach" });
        await expect(tryQ(q, "select * from public.public_coaches")).rejects.toThrow(/permission denied/);
        await q("reset role");
        const lead = (await q("select id, owner_id, notes from public.leads where email = 'coach@example.test'")).rows[0];
        expect(lead.owner_id).toBe(U.mentorA);
        expect(lead.notes).toContain("Preferred coach: Mentor A");
        const task = (await q("select mentor_id from public.mentor_tasks where notes like '%coach@example.test%'")).rows;
        expect(task).toEqual([{ mentor_id: U.mentorA }]);
        // The chosen coach sees the lead; a client sees no coach mappings.
        await q("set local role authenticated");
        await q("select set_config('request.jwt.claim.sub', $1, true)", [U.mentorA]);
        expect((await q("select count(*)::int n from public.leads where email = 'coach@example.test'")).rows[0].n).toBe(1);
        await q("select set_config('request.jwt.claim.sub', $1, true)", [U.client1]);
        expect((await q("select count(*)::int n from public.public_coaches")).rows[0].n).toBe(0);
      });
    });

    it("the nine-argument form still works for pages open on the previous release", async () => {
      await as(null, async (q) => {
        await tryQ(q, "select public.submit_mentorship_application('Old Page', 'oldpage@example.test', '(206) 555-0100', null, null, 'Still works after the update.', null, null, 'any')");
      });
    });

    it("contact messages are logged as inbound notes, not outreach", async () => {
      await as(null, async (q) => {
        await tryQ(q, "select public.submit_contact_message('Note Person', 'note@example.test', null, 'other', 'A long enough message here')");
        await q("reset role");
        const kinds = (await q("select a.kind from public.lead_activities a join public.leads l on l.id = a.lead_id where l.email = 'note@example.test'")).rows;
        expect(kinds).toEqual([{ kind: "note" }]);
      });
    });
  });

  describe("sales pipeline (CRM)", () => {
    const L = "30000000-0000-4000-8000-0000000000a1";
    const seedLead = (q: (sql: string, p?: unknown[]) => Promise<unknown>) =>
      q("insert into public.leads (id, owner_id, full_name, stage) values ($1, $2, 'Pipeline Prospect', 'contacted')", [L, U.mentorA]);

    it("the owning mentor and the admin can work a lead; another mentor and clients see nothing", async () => {
      await as(U.mentorA, async (q) => {
        await seedLead(q);
        await q("update public.leads set stage = 'mentorship_offered', stage_position = 3 where id = $1", [L]);
        await q("insert into public.lead_activities (lead_id, actor_id, kind, summary) values ($1, $2, 'call', 'Intro call')", [L, U.mentorA]);
        expect((await q("select stage from public.leads where id = $1", [L])).rows).toEqual([{ stage: "mentorship_offered" }]);
      });
      await as(U.admin, async (q) => {
        await q("reset role"); await seedLead(q); await q("set local role authenticated");
        expect((await q("select count(*)::int n from public.leads where id = $1", [L])).rows[0].n).toBe(1);
        await q("delete from public.leads where id = $1", [L]);
        expect((await q("select count(*)::int n from public.leads where id = $1", [L])).rows[0].n).toBe(0);
      });
      for (const uid of [U.mentorB, U.client1]) {
        await as(uid, async (q) => {
          await q("reset role");
          await seedLead(q);
          await q("insert into public.lead_activities (lead_id, kind, summary) values ($1, 'note', 'private sales note')", [L]);
          await q("set local role authenticated");
          expect((await q("select * from public.leads where id = $1", [L])).rows).toHaveLength(0);
          expect((await q("select * from public.lead_activities where lead_id = $1", [L])).rows).toHaveLength(0);
          const upd = await q("update public.leads set stage = 'enrolled' where id = $1 returning id", [L]);
          expect(upd.rows).toHaveLength(0);
          await expect(q("insert into public.lead_activities (lead_id, kind, summary) values ($1, 'note', 'x')", [L])).rejects.toThrow(/row-level security/);
        });
      }
    });

    it("a mentor can't create a lead owned by someone else", async () => {
      await as(U.mentorA, async (q) => {
        await expect(q("insert into public.leads (owner_id, full_name) values ($1, 'Sneaky')", [U.mentorB])).rejects.toThrow(/row-level security/);
      });
    });
  });

  describe("payment alerts", () => {
    it("only the server (service role) can raise a payment alert; each Stripe object raises one task", async () => {
      for (const uid of [null, U.client1, U.admin]) {
        await expect(as(uid, (q) => q("select public.flag_payment_issue('dispute', 'dp_x', 'Payment disputed', 'n')"))).rejects.toThrow(/permission denied/);
      }
      await asService(async (q) => {
        const first = (await q("select public.flag_payment_issue('dispute', 'dp_test_1', 'Payment disputed: $275.00', 'Respond in Stripe') ok")).rows[0].ok;
        const again = (await q("select public.flag_payment_issue('dispute', 'dp_test_1', 'Payment disputed: $275.00', 'Respond in Stripe') ok")).rows[0].ok;
        expect([first, again]).toEqual([true, false]);
        await q("reset role");
        const tasks = (await q("select mentor_id, priority from public.mentor_tasks where title = 'Payment disputed: $275.00'")).rows;
        expect(tasks).toEqual([{ mentor_id: U.admin, priority: "high" }]);
      });
    });
  });
  describe("body stats and progress photos", () => {
    it("the client owns their stats and weigh-ins; their mentor reads them; others see nothing", async () => {
      await as(U.client1, async (q) => {
        await q("insert into public.client_body_stats (client_id, birth_date, height_in) values ($1, '1990-04-02', 70)", [U.client1]);
        await q("insert into public.progress_measurements (client_id, measured_on, body_weight, weight_unit) values ($1, current_date, 205, 'lb')", [U.client1]);
        await expect(q("insert into public.client_body_stats (client_id, height_in) values ($1, 66)", [U.client2])).rejects.toThrow(/row-level security/);
        await expect(q("insert into public.client_body_stats (client_id, height_in) values ($1, 20)", [U.client1])).rejects.toThrow();
      });
      const seed = (q: (sql: string, p?: unknown[]) => Promise<unknown>) => q("insert into public.client_body_stats (client_id, height_in) values ($1, 70)", [U.client1]);
      for (const [uid, n] of [[U.mentorA, 1], [U.admin, 1], [U.mentorB, 0], [U.client2, 0]] as const) {
        await as(uid, async (q) => {
          await q("reset role"); await seed(q); await q("set local role authenticated");
          expect((await q("select * from public.client_body_stats where client_id = $1", [U.client1])).rows).toHaveLength(n);
          const upd = await q("update public.client_body_stats set height_in = 60 where client_id = $1 returning 1", [U.client1]);
          expect(upd.rows).toHaveLength(0);
        });
      }
    });

    it("a mentor sees only photos the client shared; other clients and mentors see none", async () => {
      const seed = (q: (sql: string, p?: unknown[]) => Promise<unknown>) => q(
        `insert into public.progress_photos (client_id, storage_path, taken_on, shared_with_mentor, is_before) values
         ($1::uuid, $1::text || '/shared.jpg', current_date, true, true), ($1::uuid, $1::text || '/private.jpg', current_date, false, false)`, [U.client1]);
      await as(U.client1, async (q) => {
        await seed(q);
        expect((await q("select * from public.progress_photos where client_id = $1", [U.client1])).rows).toHaveLength(2);
        await expect(q("insert into public.progress_photos (client_id, storage_path, taken_on) values ($1, $2, current_date)", [U.client1, U.client2 + "/x.jpg"])).rejects.toThrow();
      });
      for (const [uid, n] of [[U.mentorA, 1], [U.mentorB, 0], [U.client2, 0]] as const) {
        await as(uid, async (q) => {
          await q("reset role"); await seed(q); await q("set local role authenticated");
          expect((await q("select * from public.progress_photos where client_id = $1", [U.client1])).rows).toHaveLength(n);
          const del = await q("delete from public.progress_photos where client_id = $1 returning 1", [U.client1]);
          expect(del.rows).toHaveLength(0);
        });
      }
    });
  });


  describe("automated reminders", () => {
    it("only the administrator reads or changes rules, delivery mode and history", async () => {
      await as(U.admin, async (q) => {
        expect((await q("select * from public.automation_rules where key = 'daily_commitment_reminder' and enabled = false")).rows).toHaveLength(1);
        expect((await q("update public.automation_rules set enabled = true where key = 'daily_commitment_reminder' returning 1")).rows).toHaveLength(1);
        await q(`insert into public.application_settings (key, value) values ('automations.delivery_mode', '"live"') on conflict (key) do update set value = excluded.value`);
      });
      for (const uid of [U.mentorA, U.client1]) {
        await as(uid, async (q) => {
          expect((await q("select * from public.automation_logs")).rows).toHaveLength(0);
          expect((await q("update public.automation_rules set enabled = true returning 1")).rows).toHaveLength(0);
          await expect(q(`insert into public.application_settings (key, value) values ('automations.delivery_mode', '"live"') on conflict (key) do update set value = excluded.value`)).rejects.toThrow(/row-level security/);
        });
      }
    });

    it("an idempotency key can only be claimed once", async () => {
      await asService(async (q) => {
        const ins = "insert into public.automation_logs (rule_id, recipient_id, idempotency_key, status, channel, subject, scheduled_for) select id, $1, 'k:1', 'queued', 'email', 's', now() from public.automation_rules where key = 'session_reminder'";
        await q(ins, [U.client1]);
        await expect(q(ins, [U.client1])).rejects.toThrow(/duplicate key/);
      });
    });

    it("job secrets are readable by the service role only", async () => {
      for (const uid of [U.admin, U.client1, null]) {
        await as(uid, async (q) => {
          await expect(q("select public.automation_secret('cron_token')")).rejects.toThrow(/permission denied/);
        });
      }
      await asService(async (q) => {
        const r = await q("select public.automation_secret('cron_token') as v, public.automation_secret('anything_else') as w");
        expect(r.rows[0].w).toBeNull();
      });
    });

    it("clients switch their own reminder emails off, not anyone else's", async () => {
      await as(U.client1, async (q) => {
        expect((await q("update public.client_profiles set reminder_emails = false where client_id = $1 returning 1", [U.client1])).rows).toHaveLength(1);
        expect((await q("update public.client_profiles set reminder_emails = false where client_id = $1 returning 1", [U.client2])).rows).toHaveLength(0);
      });
    });
  });


  describe("push subscriptions and notification preferences", () => {
    const sub = (uid: string, n: number) => [uid, `https://push.example.test/${uid}/${n}`, "p".repeat(20), "a".repeat(16)];

    it("people see and remove only their own devices", async () => {
      await as(U.client1, async (q) => {
        await q("insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, $2, $3, $4)", sub(U.client1, 1));
        expect((await q("select * from public.push_subscriptions")).rows).toHaveLength(1);
        await expect(q("insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, $2, $3, $4)", sub(U.client2, 1))).rejects.toThrow(/row-level security/);
      });
      for (const uid of [U.mentorA, U.admin, U.client2]) {
        await as(uid, async (q) => {
          await q("reset role");
          await q("insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, $2, $3, $4)", sub(U.client1, 2));
          await q("set local role authenticated");
          expect((await q("select * from public.push_subscriptions where user_id = $1", [U.client1])).rows).toHaveLength(0);
          expect((await q("delete from public.push_subscriptions where user_id = $1 returning 1", [U.client1])).rows).toHaveLength(0);
        });
      }
      await as(null, async (q) => {
        await expect(q("select * from public.push_subscriptions")).rejects.toThrow(/permission denied/);
      });
    });

    it("only https push endpoints are accepted", async () => {
      await as(U.client1, async (q) => {
        await expect(q("insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, 'http://evil.test/x', $2, $3)", [U.client1, "p".repeat(20), "a".repeat(16)])).rejects.toThrow(/check constraint/);
      });
    });

    it("email preferences are private to each person", async () => {
      await as(U.client1, async (q) => {
        await q("insert into public.notification_preferences (user_id, email_updates) values ($1, false)", [U.client1]);
        await expect(q("insert into public.notification_preferences (user_id, email_updates) values ($1, false)", [U.client2])).rejects.toThrow(/row-level security/);
      });
      await as(U.mentorA, async (q) => {
        await q("reset role");
        await q("insert into public.notification_preferences (user_id, email_updates) values ($1, false)", [U.client1]);
        await q("set local role authenticated");
        expect((await q("select * from public.notification_preferences where user_id = $1", [U.client1])).rows).toHaveLength(0);
      });
    });

    it("the push signing key is readable by the service role only", async () => {
      await as(U.admin, async (q) => {
        await expect(q("select public.automation_secret('vapid_private_key')")).rejects.toThrow(/permission denied/);
      });
    });
  });

  describe("workout designer", () => {
    const plan = (client: string) => ["insert into public.workout_plans (client_id, name, starts_on, schedule) values ($1, 'Plan', '2026-12-01', '{\"days\":{}}') returning id", [client]] as [string, unknown[]];

    it("the shared exercise library is readable by everyone signed in, written by staff", async () => {
      await as(U.mentorA, async (q) => {
        await q("insert into public.exercises (name, category) values ('Coach lift', 'strength')");
      });
      await as(U.client1, async (q) => {
        await q("reset role");
        await q("insert into public.exercises (name, category) values ('Library lift', 'strength')");
        await q("set local role authenticated");
        expect((await q("select name from public.exercises where owner_client_id is null")).rows.map((r) => r.name)).toContain("Library lift");
        await expect(q("insert into public.exercises (name, category) values ('Client lift', 'strength')")).rejects.toThrow(/row-level security/);
      });
    });

    it("workout templates are staff-only", async () => {
      await as(U.mentorA, async (q) => {
        await q("insert into public.workout_templates (name, structure) values ('Upper A', '[]')");
      });
      await as(U.client1, async (q) => {
        await q("reset role");
        await q("insert into public.workout_templates (name, structure) values ('Upper A', '[]')");
        await q("set local role authenticated");
        expect((await q("select * from public.workout_templates")).rows).toHaveLength(0);
        await expect(q("insert into public.workout_templates (name, structure) values ('Mine', '[]')")).rejects.toThrow(/row-level security/);
      });
    });

    it("a plan is written by the client's coach and read by that client only", async () => {
      await as(U.mentorA, async (q) => {
        await q(...plan(U.client1));
        await expect(q(...plan(U.client2))).rejects.toThrow(/row-level security/);
      });
      await as(U.client1, async (q) => {
        await q("reset role");
        await q(...plan(U.client1));
        await q(...plan(U.client2));
        await q("set local role authenticated");
        expect((await q("select client_id from public.workout_plans")).rows.map((r) => r.client_id)).toEqual([U.client1]);
        await expect(q(...plan(U.client1))).rejects.toThrow(/row-level security/);
      });
      await as(U.mentorB, async (q) => {
        await q("reset role");
        await q(...plan(U.client1));
        await q("set local role authenticated");
        expect((await q("select * from public.workout_plans where client_id = $1", [U.client1])).rows).toHaveLength(0);
      });
    });

    it("clients log their own sets; their coach reads them; nobody else does", async () => {
      await as(U.client1, async (q) => {
        const s = (await q("insert into public.workout_sessions (client_id, performed_on, title) values ($1, '2026-12-14', 'Upper A') returning id", [U.client1])).rows[0].id;
        await q("insert into public.workout_exercise_logs (workout_session_id, client_id, set_number, reps, weight, weight_unit) values ($1, $2, 1, 8, 135, 'lb')", [s, U.client1]);
        await expect(q("insert into public.workout_sessions (client_id, performed_on) values ($1, '2026-12-14')", [U.client2])).rejects.toThrow(/row-level security/);
      });
      for (const [uid, visible] of [[U.mentorA, 1], [U.admin, 1], [U.mentorB, 0], [U.client2, 0]] as const) {
        await as(uid, async (q) => {
          await q("reset role");
          const s = (await q("insert into public.workout_sessions (client_id, performed_on) values ($1, '2026-12-14') returning id", [U.client1])).rows[0].id;
          await q("insert into public.workout_exercise_logs (workout_session_id, client_id, set_number, reps) values ($1, $2, 1, 8)", [s, U.client1]);
          await q("set local role authenticated");
          expect((await q("select * from public.workout_exercise_logs where client_id = $1", [U.client1])).rows).toHaveLength(visible);
        });
      }
    });
  });

  describe("team management", () => {
    const mentorOf = async (q: (sql: string, p?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>, client: string) =>
      (await q("select mentor_id from public.mentor_client_assignments where client_id = $1 and ended_at is null and is_primary", [client])).rows.map((r) => r.mentor_id);

    it("only the administrator can move a client to another mentor", async () => {
      await as(U.admin, async (q) => {
        await q("select public.assign_client_mentor($1, $2)", [U.client1, U.mentorB]);
        expect(await mentorOf(q, U.client1)).toEqual([U.mentorB]);
        await q("select public.assign_client_mentor($1, $2)", [U.client1, U.mentorB]); // no-op
        expect(await mentorOf(q, U.client1)).toEqual([U.mentorB]);
        await expect(q("select public.assign_client_mentor($1, $2)", [U.client1, U.client2])).rejects.toThrow(/not an active mentor/);
      });
      for (const uid of [U.mentorA, U.client1]) {
        await as(uid, async (q) => {
          await expect(q("select public.assign_client_mentor($1, $2)", [U.client1, uid])).rejects.toThrow(/not permitted/);
        });
      }
      await as(null, async (q) => {
        await expect(q("select public.assign_client_mentor($1, $2)", [U.client1, U.mentorA])).rejects.toThrow(/permission denied/);
      });
    });

    it("a client has at most one active primary mentor", async () => {
      await as(U.admin, async (q) => {
        await expect(q("insert into public.mentor_client_assignments (mentor_id, client_id) values ($1, $2)", [U.mentorB, U.client1])).rejects.toThrow(/mca_one_active_primary/);
      });
    });

    it("only the administrator can remove or restore a client; removing turns the login off and keeps the records", async () => {
      for (const uid of [U.mentorA, U.client1]) {
        await as(uid, (q) => expect(q("select public.set_client_active($1, false)", [U.client2])).rejects.toThrow(/not permitted/));
      }
      await as(null, (q) => expect(q("select public.set_client_active($1, false)", [U.client2])).rejects.toThrow(/permission denied/));
      await as(U.admin, (q) => expect(q("select public.set_client_active($1, false)", [U.mentorA])).rejects.toThrow(/isn't a client/));
      await as(U.admin, async (q) => {
        const subs = (await q("select public.set_client_active($1, false) as s", [U.client2])).rows[0].s;
        expect(subs).toEqual([]);
        expect((await q("select deactivated_at is not null as off from public.profiles where id = $1", [U.client2])).rows[0].off).toBe(true);
        expect((await q("select count(*)::int n from public.client_profiles where client_id = $1", [U.client2])).rows[0].n).toBe(1);
        expect((await q("select count(*)::int n from public.audit_logs where action = 'client.removed' and client_id = $1", [U.client2])).rows[0].n).toBe(1);
        await q("select public.set_client_active($1, true)", [U.client2]);
        expect((await q("select deactivated_at is null as on from public.profiles where id = $1", [U.client2])).rows[0].on).toBe(true);
      });
    });

    it("turning a mentor off hands their clients to the administrator and cuts their access", async () => {
      await as(U.admin, async (q) => {
        expect((await q("select public.set_staff_active($1, false) as n", [U.mentorA])).rows[0].n).toBe(1);
        expect(await mentorOf(q, U.client1)).toEqual([U.admin]);
        await q("select set_config('request.jwt.claim.sub', $1, true)", [U.mentorA]);
        expect((await q("select * from public.client_profiles")).rows).toHaveLength(0);
        expect((await q("select * from public.session_notes")).rows).toHaveLength(0);
      });
      await as(U.admin, (q) => expect(q("select public.set_staff_active($1, false)", [U.admin])).rejects.toThrow(/your own access/));
      await as(U.admin, (q) => expect(q("select public.set_staff_active($1, false)", [U.client1])).rejects.toThrow(/not a mentor/));
      await as(U.admin, async (q) => {
        await q("select public.set_staff_active($1, false)", [U.mentorA]);
        await q("select public.set_staff_active($1, true)", [U.mentorA]);
        await q("select public.assign_client_mentor($1, $2)", [U.client1, U.mentorA]);
        expect(await mentorOf(q, U.client1)).toEqual([U.mentorA]);
        await q("select public.set_staff_active($1, false)", [U.mentorA]);
        await expect(q("select public.assign_client_mentor($1, $2)", [U.client1, U.mentorA])).rejects.toThrow(/not an active mentor/);
      });
      await as(U.mentorB, async (q) => {
        await expect(q("select public.set_staff_active($1, false)", [U.mentorA])).rejects.toThrow(/not permitted/);
      });
    });
  });

  describe("profile photos", () => {
    const canSee = (viewer: string | null, target: string) =>
      // app_private isn't callable directly by `authenticated` (only via policies), so evaluate it as the
      // owner with the viewer's JWT subject set: auth.uid() reads the claim, not the role.
      as(viewer, async (q) => { await q("reset role"); return (await q("select app_private.can_view_avatar($1) as ok", [target])).rows[0].ok; });

    it("people see their own photo, staff see everyone's, and everyone sees their coaches'", async () => {
      expect(await canSee(U.client1, U.client1)).toBe(true);
      expect(await canSee(U.mentorB, U.client1)).toBe(true);
      expect(await canSee(U.admin, U.client2)).toBe(true);
      expect(await canSee(U.client1, U.mentorA)).toBe(true);
      expect(await canSee(U.client2, U.admin)).toBe(true);
      expect(await canSee(null, U.mentorA)).toBe(false);
    });

    it("clients see each other's photos only while both are in the community chat", async () => {
      const r = await as(U.client1, async (q) => {
        await q("reset role");
        await q("insert into public.feature_flags (key, enabled, description) values ('community', true, 'x') on conflict (key) do update set enabled = true");
        await q("insert into public.community_members (user_id, display_name, guidelines_version) values ($1, 'One', 'v1'), ($2, 'Two', 'v1') on conflict (user_id) do update set removed_at = null", [U.client1, U.client2]);
        const both = (await q("select app_private.can_view_avatar($1) as ok", [U.client2])).rows[0].ok;
        await q("update public.community_members set removed_at = now() where user_id = $1", [U.client2]);
        const removed = (await q("select app_private.can_view_avatar($1) as ok", [U.client2])).rows[0].ok;
        return { both, removed };
      });
      expect(r).toEqual({ both: true, removed: false });
    });
  });

  describe("daily timeline", () => {
    const row = (q: (sql: string, p?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>) =>
      q("select scheduled_time::text t, day_block b, reminder_time::text r from public.habits where id = $1", [H1]).then((r) => r.rows[0]);

    it("clients can always set their own reminder, but not move a commitment unless allowed", async () => {
      const r = await as(U.client1, async (q) => {
        await q("select public.adjust_my_commitment($1, null, null, '06:00', false)", [H1]);
        return row(q);
      });
      expect(r).toEqual({ t: null, b: null, r: "06:00:00" });
      await expect(as(U.client1, (q) => q("select public.adjust_my_commitment($1, '05:30', 'morning', null, true)", [H1]))).rejects.toThrow(/not permitted/);
    });

    it("with the mentor's permission the client can move it; nobody can touch another client's commitment", async () => {
      const r = await as(U.client1, async (q) => {
        await q("reset role");
        await q("update public.habits set client_can_adjust = true where id = $1", [H1]);
        await q("set local role authenticated");
        await q("select public.adjust_my_commitment($1, '05:30', 'morning', '05:25', true)", [H1]);
        return row(q);
      });
      expect(r).toEqual({ t: "05:30:00", b: "morning", r: "05:25:00" });
      await expect(as(U.client2, (q) => q("select public.adjust_my_commitment($1, null, null, '06:00', false)", [H1]))).rejects.toThrow(/not found/);
      await expect(as(U.mentorA, (q) => q("select public.adjust_my_commitment($1, null, null, '06:00', false)", [H1]))).rejects.toThrow(/not found/);
      await expect(as(null, (q) => q("select public.adjust_my_commitment($1, null, null, '06:00', false)", [H1]))).rejects.toThrow(/permission denied/);
    });

    it("rejects an unknown section", async () => {
      await expect(as(U.client1, (q) => q("select public.adjust_my_commitment($1, null, 'midnight', null, false)", [H1]))).rejects.toThrow(/invalid section/);
    });
  });

  describe("routine builder", () => {
    const STARTER = "00000000-0000-4000-8000-0000000a0001";
    // The suite truncates auth.users with cascade, which also empties routine_templates: re-seed starters.
    beforeAll(async () => {
      const sql = readFileSync("supabase/migrations/20261229000029_routine_builder.sql", "utf8");
      await db.query(sql.slice(sql.indexOf("insert into public.routine_templates")));
    });
    const count = (q: (sql: string, p?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>, sql: string, p?: unknown[]) =>
      q(sql, p).then((r) => Number(r.rows[0].n));

    it("mentors read the template library; clients and anonymous users can't", async () => {
      expect(await as(U.mentorA, (q) => count(q, "select count(*) n from public.routine_templates where is_starter"))).toBe(5);
      expect(await as(U.client1, (q) => count(q, "select count(*) n from public.routine_templates"))).toBe(0);
      await expect(as(null, (q) => count(q, "select count(*) n from public.routine_templates"))).rejects.toThrow(/permission denied/);
    });

    it("mentors edit only their own templates; starters are admin-only", async () => {
      const n = await as(U.mentorA, async (q) => {
        await q("insert into public.routine_templates (name, items, created_by) values ('Mine', '[]', $1)", [U.mentorA]);
        return count(q, "with u as (update public.routine_templates set name = 'Hacked' where id = $1 returning 1) select count(*) n from u", [STARTER]);
      });
      expect(n).toBe(0);
      await expect(as(U.mentorA, (q) => q("insert into public.routine_templates (name, items, created_by, is_starter) values ('Fake', '[]', $1, true)", [U.mentorA]))).rejects.toThrow(/row-level security/);
      await expect(as(U.mentorA, (q) => q("insert into public.routine_templates (name, items, created_by) values ('Theirs', '[]', $1)", [U.mentorB]))).rejects.toThrow(/row-level security/);
      const b = await as(U.mentorB, async (q) => {
        await q("reset role");
        await q("insert into public.routine_templates (id, name, items, created_by) values ('30000000-0000-4000-8000-0000000000aa', 'A''s', '[]', $1)", [U.mentorA]);
        await q("set local role authenticated");
        return count(q, "with d as (delete from public.routine_templates where id = '30000000-0000-4000-8000-0000000000aa' returning 1) select count(*) n from d");
      });
      expect(b).toBe(0);
      expect(await as(U.admin, (q) => count(q, "with u as (update public.routine_templates set name = name where id = $1 returning 1) select count(*) n from u", [STARTER]))).toBe(1);
    });

    it("drafts are visible only to the client's coaches, never to the client", async () => {
      const insert = (q: (sql: string, p?: unknown[]) => Promise<unknown>) =>
        q("insert into public.routine_drafts (client_id, items, effective_from, updated_by) values ($1, '[]', current_date, $2)", [U.client1, U.mentorA]);
      expect(await as(U.mentorA, async (q) => { await insert(q); return count(q, "select count(*) n from public.routine_drafts"); })).toBe(1);
      await expect(as(U.mentorB, (q) => insert(q))).rejects.toThrow(/row-level security/);
      await expect(as(U.client1, (q) => insert(q))).rejects.toThrow(/row-level security/);
      expect(await as(U.client1, async (q) => {
        await q("reset role");
        await q("insert into public.routine_drafts (client_id, items, effective_from) values ($1, '[]', current_date)", [U.client1]);
        await q("set local role authenticated");
        return count(q, "select count(*) n from public.routine_drafts");
      })).toBe(0);
    });
  });


  describe("nutrition plans and check-ins", () => {
    const plan = (client: string) => ["insert into public.nutrition_plans (client_id, template_key, name, calories, protein_g, carbs_g, fat_g, meals) values ($1, 'balanced', 'Balanced', 2000, 150, 200, 67, '[{\"name\":\"Lunch\",\"items\":[]}]')", [client]] as [string, unknown[]];
    const checkin = (client: string, day = "current_date") => [`insert into public.nutrition_checkins (client_id, checkin_date, plan_rating, protein_hit, water_glasses, produce) values ($1, ${day}, 4, true, 8, true)`, [client]] as [string, unknown[]];

    it("a plan is written by the client's coach and read by that client only", async () => {
      await as(U.mentorA, async (q) => {
        await q(...plan(U.client1));
        await expect(q(...plan(U.client2))).rejects.toThrow(/row-level security/);
      });
      await as(U.client1, async (q) => {
        await q("reset role");
        await q(...plan(U.client1));
        await q(...plan(U.client2));
        await q("set local role authenticated");
        expect((await q("select client_id from public.nutrition_plans")).rows.map((r) => r.client_id)).toEqual([U.client1]);
      });
      await as(U.mentorB, async (q) => {
        await q("reset role");
        await q(...plan(U.client1));
        await q("set local role authenticated");
        expect((await q("select * from public.nutrition_plans where client_id = $1", [U.client1])).rows).toHaveLength(0);
      });
    });

    it("a client can change only their own swaps and meals, never the mentor's targets", async () => {
      await as(U.mentorA, async (q) => { await q(...plan(U.client1)); });
      await as(U.client1, async (q) => {
        await q("reset role");
        await q(...plan(U.client1));
        await q(...plan(U.client2));
        await q("set local role authenticated");
        const r = await q(`update public.nutrition_plans set client_swaps = '{"3.0":"chicken"}', meals = '[{"name":"Dinner","items":[]}]' where client_id = $1 returning client_id`, [U.client1]);
        expect(r.rows).toHaveLength(1);
        expect((await q("update public.nutrition_plans set client_swaps = '{}' where client_id = $1 returning client_id", [U.client2])).rows).toHaveLength(0);
      });
      await as(U.client1, async (q) => {
        await q("reset role");
        await q(...plan(U.client1));
        await q("set local role authenticated");
        await expect(q("update public.nutrition_plans set calories = 4000 where client_id = $1", [U.client1])).rejects.toThrow(/Only the mentor/);
      });
      await as(U.client1, async (q) => {
        await q("reset role");
        await q(...plan(U.client1));
        await q("set local role authenticated");
        await expect(q(`update public.nutrition_plans set meal_times = '["05:00"]' where client_id = $1`, [U.client1])).rejects.toThrow(/Only the mentor/);
      });
      await as(U.client1, async (q) => {
        await q("reset role");
        await q(...plan(U.client1));
        await q("set local role authenticated");
        await expect(q(`update public.nutrition_plans set edits = '{"0.0": {"food": "egg", "removed": true}}' where client_id = $1`, [U.client1])).rejects.toThrow(/Only the mentor/);
      });
      await as(U.mentorA, async (q) => {
        await q(...plan(U.client1));
        expect((await q("update public.nutrition_plans set calories = 2500, client_swaps = '{}' where client_id = $1 returning client_id", [U.client1])).rows).toHaveLength(1);
        expect((await q(`update public.nutrition_plans set meal_times = '["07:00", null] ' where client_id = $1 returning client_id`, [U.client1])).rows).toHaveLength(1);
        await expect(q(`update public.nutrition_plans set meal_times = '{"a":1}' where client_id = $1`, [U.client1])).rejects.toThrow(/check constraint/);
      });
    });

    it("clients move their own meal times but not the mentor's", async () => {
      await as(U.mentorA, async (q) => {
        await q(...plan(U.client1));
        await q("select set_config('request.jwt.claim.sub', $1, true)", [U.client1]);
        const r = await q(`update public.nutrition_plans set client_meal_times = '[null, "13:30"]' where client_id = $1 returning client_meal_times`, [U.client1]);
        expect(r.rows[0].client_meal_times).toEqual([null, "13:30"]);
        await expect(q(`update public.nutrition_plans set meal_times = '["06:00"]' where client_id = $1`, [U.client1])).rejects.toThrow(/Only the mentor/);
      });
      await as(U.mentorA, async (q) => {
        await q(...plan(U.client1));
        await q("select set_config('request.jwt.claim.sub', $1, true)", [U.client1]);
        await expect(q(`update public.nutrition_plans set client_meal_times = '{}' where client_id = $1`, [U.client1])).rejects.toThrow(/check constraint/);
      });
      await as(U.mentorA, async (q) => {
        await q(...plan(U.client1));
        await q("select set_config('request.jwt.claim.sub', $1, true)", [U.client2]);
        expect((await q(`update public.nutrition_plans set client_meal_times = '["05:00"]' where client_id = $1 returning 1`, [U.client1])).rows).toHaveLength(0);
      });
    });

    it("meal check-offs: the client ticks their own recent days; their coach reads; others see nothing", async () => {
      const tick = (client: string, day = "current_date", meal = 0) => [`insert into public.nutrition_meal_checks (client_id, check_date, meal_index) values ($1, ${day}, ${meal})`, [client]] as [string, unknown[]];
      await as(U.client1, async (q) => {
        await q(...tick(U.client1));
        await q(...tick(U.client1, "current_date", 2));
        expect((await q("select meal_index from public.nutrition_meal_checks where client_id = $1 order by 1", [U.client1])).rows.map((r) => r.meal_index)).toEqual([0, 2]);
        expect((await q("delete from public.nutrition_meal_checks where client_id = $1 and meal_index = 2 returning meal_index", [U.client1])).rows).toHaveLength(1);
      });
      await as(U.client1, async (q) => { await expect(q(...tick(U.client2))).rejects.toThrow(/row-level security/); });
      await as(U.client1, async (q) => { await expect(q(...tick(U.client1, "current_date - 10"))).rejects.toThrow(/row-level security/); });
      await as(U.client1, async (q) => { await expect(q(...tick(U.client1, "current_date", 9))).rejects.toThrow(/check constraint/); });
      await as(U.mentorA, async (q) => {
        await q("reset role");
        await q(...tick(U.client1));
        await q("set local role authenticated");
        expect((await q("select * from public.nutrition_meal_checks where client_id = $1", [U.client1])).rows).toHaveLength(1);
        await expect(q(...tick(U.client1, "current_date", 1))).rejects.toThrow(/row-level security/); // coach can't tick for them
      });
      await as(U.mentorB, async (q) => {
        await q("reset role");
        await q(...tick(U.client1));
        await q("set local role authenticated");
        expect((await q("select * from public.nutrition_meal_checks where client_id = $1", [U.client1])).rows).toHaveLength(0);
      });
    });

    it("rejects calorie targets outside 1,200–5,000", async () => {
      await as(U.mentorA, async (q) => {
        await expect(q("insert into public.nutrition_plans (client_id, template_key, name, calories, protein_g, carbs_g, fat_g, meals) values ($1, 'balanced', 'Too low', 900, 70, 90, 30, '[{}]')", [U.client1])).rejects.toThrow(/check constraint/);
      });
    });

    it("check-ins are written by the client for recent days only and read by their coach", async () => {
      await as(U.client1, async (q) => {
        await q(...checkin(U.client1));
        await q(...checkin(U.client1, "current_date - 1"));
        await expect(q(...checkin(U.client1, "current_date - 10"))).rejects.toThrow(/row-level security/);
      });
      await as(U.client1, async (q) => {
        await expect(q(...checkin(U.client2))).rejects.toThrow(/row-level security/);
      });
      await as(U.mentorA, async (q) => {
        await q("reset role");
        await q(...checkin(U.client1));
        await q(...checkin(U.client2));
        await q("set local role authenticated");
        expect((await q("select client_id from public.nutrition_checkins")).rows.map((r) => r.client_id)).toEqual([U.client1]);
        await expect(q(...checkin(U.client1, "current_date - 1"))).rejects.toThrow(/row-level security/);
      });
      await as(null, async (q) => {
        await expect(q("select * from public.nutrition_checkins")).rejects.toThrow();
      });
    });
  });


  describe("personal to-dos (migration 45)", () => {
    const add = (client: string) => [`insert into public.client_todos (client_id, title, one_time_date) values ($1, 'Pick up kids', current_date) returning id`, [client]] as [string, unknown[]];
    const tick = (todo: unknown, client: string, day = "current_date") => [`insert into public.client_todo_checks (todo_id, client_id, check_date) values ($1, $2, ${day})`, [todo, client]] as [string, unknown[]];

    it("the client writes and ticks their own; their coach reads and can remove; others see nothing", async () => {
      await as(U.client1, async (q) => {
        const id = (await q(...add(U.client1))).rows[0].id;
        await q(...tick(id, U.client1));
        expect((await q("select * from public.client_todo_checks where todo_id = $1", [id])).rows).toHaveLength(1);
        expect((await q("update public.client_todos set title = 'Call Mom' where id = $1 returning id", [id])).rows).toHaveLength(1);
        await expect(q(...tick(id, U.client1, "current_date - 10"))).rejects.toThrow(/row-level security/);
      });
      await as(U.client1, async (q) => { await expect(q(...add(U.client2))).rejects.toThrow(/row-level security/); });
      await as(U.client2, async (q) => {
        await q("reset role");
        const id = (await q(...add(U.client1))).rows[0].id;
        await q("set local role authenticated");
        expect((await q("select * from public.client_todos")).rows).toHaveLength(0);
        expect((await q("delete from public.client_todos where id = $1 returning id", [id])).rows).toHaveLength(0);
        await expect(q(...tick(id, U.client2))).rejects.toThrow(/row-level security/); // not their to-do
      });
      await as(U.mentorA, async (q) => {
        await q("reset role");
        const id = (await q(...add(U.client1))).rows[0].id;
        await q("set local role authenticated");
        expect((await q("select * from public.client_todos where client_id = $1", [U.client1])).rows).toHaveLength(1);
        expect((await q("update public.client_todos set title = 'x' where id = $1 returning id", [id])).rows).toHaveLength(0); // can't edit theirs
        expect((await q("delete from public.client_todos where id = $1 returning id", [id])).rows).toHaveLength(1); // removes it when making it a commitment
      });
      await as(U.mentorA, async (q) => {
        await q("reset role");
        const id = (await q(...add(U.client1))).rows[0].id;
        await q("set local role authenticated");
        await expect(q(...tick(id, U.client1))).rejects.toThrow(/row-level security/); // can't tick for them
      });
      await as(U.mentorB, async (q) => {
        await q("reset role");
        const id = (await q(...add(U.client1))).rows[0].id;
        await q("set local role authenticated");
        expect((await q("select * from public.client_todos")).rows).toHaveLength(0);
        expect((await q("delete from public.client_todos where id = $1 returning id", [id])).rows).toHaveLength(0);
      });
      await as(null, async (q) => { await expect(q("select * from public.client_todos")).rejects.toThrow(); });
    });

    it("a to-do is either one date or repeating days, never both or neither", async () => {
      await as(U.client1, async (q) => {
        await expect(q("insert into public.client_todos (client_id, title) values ($1, 'x')", [U.client1])).rejects.toThrow(/check constraint/);
      });
      await as(U.client1, async (q) => {
        await expect(q("insert into public.client_todos (client_id, title, one_time_date, days_of_week) values ($1, 'x', current_date, '{1}')", [U.client1])).rejects.toThrow(/check constraint/);
      });
      await as(U.client1, async (q) => {
        await expect(q("insert into public.client_todos (client_id, title, days_of_week) values ($1, 'x', '{9}')", [U.client1])).rejects.toThrow(/check constraint/);
      });
    });
  });
});
