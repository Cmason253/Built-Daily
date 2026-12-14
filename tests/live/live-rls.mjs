/**
 * Live authorization check against a real Supabase project seeded with the fictional demo data.
 * Signs in as demo clients through the public API (anon key + their own session) and confirms they
 * cannot reach each other's data. Read-only except for writes that are expected to be REJECTED.
 *
 *   NEXT_PUBLIC_SUPABASE_URL=... NEXT_PUBLIC_SUPABASE_ANON_KEY=... BUILT_DAILY_LIVE_TEST_PASSWORD=... npm run test:live
 *
 * Never point this at a production project: it needs the demo accounts and their password.
 */
import { createClient } from "@supabase/supabase-js";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, pw = process.env.BUILT_DAILY_LIVE_TEST_PASSWORD;
if (!url || !anon || !pw) { console.error("Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and BUILT_DAILY_LIVE_TEST_PASSWORD."); process.exit(2); }
const ID = { corey: "00000000-0000-4000-8000-000000000001", marcus: "00000000-0000-4000-8000-000000000101", danielle: "00000000-0000-4000-8000-000000000102" };
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) pass++; else fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  " + extra}`); };
const client = () => createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
async function login(email) { const c = client(); const r = await c.auth.signInWithPassword({ email, password: pw }); if (r.error) throw new Error(`${email}: ${r.error.message}`); return c; }

const anonC = client();
check("signed-out visitor sees no profiles", ((await anonC.from("profiles").select("id")).data ?? []).length === 0);
check("wrong password is rejected", !!(await anonC.auth.signInWithPassword({ email: "marcus@demo.builtdaily.test", password: "wrong-password-123" })).error);
check("public sign-up is closed", !!(await anonC.auth.signUp({ email: "someone@demo.builtdaily.test", password: "a-long-password-123" })).error);

const m = await login("marcus@demo.builtdaily.test");
const d = await login("danielle@demo.builtdaily.test");
check("Marcus can read his own profile", ((await m.from("profiles").select("id").eq("id", ID.marcus)).data ?? []).length === 1);
for (const t of ["habits", "habit_completions", "daily_checkins", "goals", "client_assessments", "week_item_completions", "client_onboarding"]) {
  const r = await m.from(t).select("*").eq("client_id", ID.danielle);
  check(`Marcus can't read Danielle's ${t}`, !r.error && r.data.length === 0, JSON.stringify(r.error ?? r.data?.length));
}
const own = await m.from("habits").select("id").eq("client_id", ID.marcus);
check("Marcus can read his own commitments", (own.data ?? []).length > 0);
const notes = await m.from("session_notes").select("visibility").eq("client_id", ID.marcus);
check("Marcus never receives private or unapproved notes", !notes.error && notes.data.every((n) => n.visibility === "client"), JSON.stringify(notes.data));
check("Marcus can't read enrollment_weeks directly (mentor notes live there)", ((await m.from("enrollment_weeks").select("mentor_notes")).data ?? []).length === 0);
const weeks = await m.rpc("my_program_weeks");
check("Marcus gets his 8 program weeks without mentor notes", !weeks.error && weeks.data.length === 8 && weeks.data.every((w) => !("mentor_notes" in w)), JSON.stringify(weeks.error));
const hijack = await m.from("habit_completions").insert({ client_id: ID.danielle, habit_id: "00000000-0000-0000-0000-000000000000", date: "2026-12-01", status: "completed" });
check("Marcus can't write into Danielle's records", !!hijack.error);
const esc = await m.from("user_roles").insert({ user_id: ID.marcus, role: "super_admin" });
check("Marcus can't make himself an administrator", !!esc.error);
const pay = await d.from("payments").select("id").eq("client_id", ID.marcus);
check("Danielle can't see Marcus's payments", !pay.error && pay.data.length === 0, JSON.stringify(pay.error));
const msgs = await d.from("messages").select("id, conversations!inner(client_id)").eq("conversations.client_id", ID.marcus);
check("Danielle can't read Marcus's messages", (msgs.data ?? []).length === 0, JSON.stringify(msgs.error));

const c = await login("corey@demo.builtdaily.test");
const aal = await c.auth.mfa.getAuthenticatorAssuranceLevel();
check("Founder account signs in at AAL1 (MFA still required for admin access)", aal.data?.currentLevel === "aal1");
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
