# BUILT DAILY — Database

PostgreSQL (Supabase). Schema is defined only by version-controlled migrations in `supabase/migrations/`.
Never edit an applied migration; add a new one.

| Migration | Contents |
|---|---|
| `…0001_foundation` | roles, profiles, user_roles, mentor_client_assignments, access helper functions, client_profiles, mentor_settings, application_settings, feature_flags, consent_records, audit_logs, data_requests |
| `…0002_coaching` | program_templates/weeks, coaching_programs, program_enrollments, enrollment_weeks, client_onboarding, client_assessments, goals, goal_milestones, habits, habit_schedules, habit_completions, rest_days, daily/weekly_checkins, coaching_sessions, session_notes, client_assignments, mentor_tasks, priority_actions, mentor_availability, mentor_time_off, educational_resources, notifications |
| `…0003_fitness_lifestyle` | exercises, workout_templates/plans/sessions, workout_exercise_logs, nutrition_logs, lifestyle_logs, progress_measurements, progress_photos |
| `…0004_messaging_scheduling` | conversations, messages, message_templates, appointments (no-double-booking exclusion constraint) |
| `…0005_commerce_crm` | products, payment_plans, promotions, leads, lead_activities, discovery_sessions, discovery_assessments, payments, subscriptions, stripe_events |
| `…0006_automation_hardening` | automation_rules (15 defaults, all disabled), automation_logs (idempotency key); revokes anon; fails if any table lacks RLS |
| `…0008_client_completion_delete` | clients may undo their own completions |
| `…0009_goal_updates` | goal progress updates + mentor feedback |
| `…0010_mentor_settings_staff_only` | mentor settings restricted to staff |
| `…0007_storage` | private buckets progress-photos, message-attachments, avatars + object policies |
| `…0011_session_summary_notes` | `session_notes.visibility` gains `summary`: in-call notes held coach-only until the mentor approves the session summary |
| `…0012_onboarding` | `client_onboarding.responses`; clients update their own row (guard blocks `completed_at`); SECURITY DEFINER functions `complete_onboarding()` (checks all steps + 4 consents, creates mentor task + notification), `book_onboarding_sessions()` (working days/hours, weekly cadence, buffer, double-booking), `my_mentor_booking_window()`, `my_mentor_busy_times()` (time ranges only) |
| `…0013_self_assessments` | Completed assessments must have all 8 ratings; clients can't insert/reschedule, submit once, only when open (baseline any time; week 4/8 from 3 days before due), server-stamped time; completing onboarding schedules baseline / week 4 (day 25) / week 8 (day 55) |
| `…0014_program_builder` | Master template (`program_templates`/`program_weeks`) writable by the super administrator only; week `content` is a bounded JSON array (≤20 items) of lessons, assignments, action items, videos and documents; `enrollment_weeks.client_id` must match its enrollment; new `week_item_completions` (client checks off assignments/action items; own rows only, coach can view) |
| `…0015_api_role_grants` | Explicit table grants: newer hosted Supabase projects no longer grant `authenticated` table access by default (found in live verification). `authenticated` gets select/insert/update/delete only (TRUNCATE/REFERENCES/TRIGGER revoked, since RLS does not cover TRUNCATE); `anon` nothing; `service_role` all. The test shim mirrors hosted defaults so a missing grant fails locally |
| `…0016_public_enrollment` | Public self-serve enrollment. `enrollment_applications` (admin-read only; no client/anon writes). Service-role-only functions called by the server after a verified Stripe payment: `provision_enrollment` (idempotent: client role + profile, mentor assignment, active enrollment starting the first Monday ≥3 days after payment in the client's time zone, template weeks copied, onboarding pre-filled from the application with the account step done, payment schedule, subscription, lead → enrolled, "Welcome" mentor task, notification, audit), `record_installment_payment` / `record_installment_failure` (match by invoice id so Stripe retries never duplicate), `complete_installment_subscription`, `record_refund`, `claim_stripe_event` / `finish_stripe_event` (webhook idempotency). Settings `enrollment.default_mentor_id`, `enrollment.start_lead_days` |
| `…0017_community_chat` | Clients' group chat ("BUILT DAILY Crew"). `community_members` (opt-in, display name, guidelines version, last read, muted/removed), `community_messages` (text ≤2,000 chars and/or one photo; server-set timestamps; no edits), `community_reactions` (one tapback per person per message), `community_reports` (one per reporter per message; creates an admin task). Members see only display names, never profiles. Functions: `join_community`, `mark_community_read`, `community_member_list`, `community_unread_count`, `delete_community_message` (author or staff; staff removals audited), `report_community_message`, `moderate_community_member` (mute/unmute/remove/restore; audited), `set_community_open` (admin). Turns the `community` flag on. Private storage bucket `community-photos` (`<author>/<uuid>.jpg`, JPEG only, 5 MB), readable by members only |
| `…0018_contact_form` | Public contact form. `submit_contact_message(name, email, phone, topic, message)` (security definer; the only thing signed-out visitors can call): validates every field, throttles one message per address per 10 minutes and 30 per hour site-wide, creates a `leads` row (stage `new_lead`, source "Website contact form"), a `lead_activities` row, and a high-priority `mentor_tasks` row for the administrator. Audit log records the topic only, never the message |
| `…0019_payment_alerts` | `flag_payment_issue(kind, reference, title, notes)` (service role only, called by the verified Stripe webhook): one high-priority administrator task per Stripe dispute, early fraud warning or failed delayed payment; deduplicated through the audit log |
| `…0020_launch_pricing` | Data only: mentorship plans set to launch pricing ($800 in full, 2 × $420, 8 × $110). Existing payments unchanged |
| `…0021_mentorship_applications` | `submit_mentorship_application` RPC (anon): validated, throttled (1 per email per 24h, 30/hour site-wide); creates a New lead worth the paid-in-full price, a note activity, a high-priority "Call {name}" task and an audit row. Contact-form activities recorded as `note` so inbound messages don't count as "contacted" |
| `…0022_body_stats` | `client_body_stats` (birth date, height; client writes, their mentor reads). `progress_photos.is_before`. Storage policy: a mentor can download a photo object only while the client shares it. Weigh-ins use `progress_measurements` |
| `…0023_reminders` | `client_profiles.reminder_emails`. `automation_logs`: status `preview`, `channel`, `subject`. Setting `automations.delivery_mode` (starts `preview`). Reminder channels and default times. `automation_secret()` reads job secrets from Vault, service role only |
| `…0024_notifications` | `push_subscriptions` (own rows only, https endpoints) and `notification_preferences` (own rows only). Event rules `event_new_message`, `event_portal_update`, `event_client_activity` (on). `automation_secret()` also serves `vapid_private_key` |
| `…0025_exercise_library` | Data only: 37 starter exercises in the shared library (`exercises`, `owner_client_id` null). Re-runnable. Workout designer uses existing `workout_templates` (`structure` = items), `workout_plans` (`schedule` = `{days: {weekday: {name, templateId, items}}}`, a copy per client), `workout_sessions` and `workout_exercise_logs` (set-by-set, `is_personal_record`) |
| `…0026_team` | Partial unique index `mca_one_active_primary` (one active primary mentor per client). `assign_client_mentor(client, mentor)` and `set_staff_active(user, active)`: SECURITY INVOKER, administrator only; turning a mentor off sets `profiles.deactivated_at` (their roles stop counting in RLS) and hands their clients to the administrator |
| `…0027_profile_photos` | `app_private.can_view_avatar(user)`: yourself, staff, anyone looking at a mentor/administrator, and community chat members looking at each other. Storage policy `avatars_read` on the private `avatars` bucket uses it. Photos are served only through `/api/avatar/<id>` after the same check in `src/lib/dal/avatar.ts` |
| `…0028_daily_timeline` | `habits.scheduled_time`, `day_block` (morning/work/family/evening), `client_can_adjust`; `reminder_time` (from 0002) is now used. `adjust_my_commitment(habit, time, block, reminder, set_schedule)`: SECURITY DEFINER, the client's own active commitment only; reminder always, time/section only when `client_can_adjust`. Rule `event_commitment_reminder` (push); `automation_logs.channel` allows `push` |
| `…0029_routine_builder` | `routine_templates` (staff-readable library; five starters seeded with fixed ids; starters admin-edited, others by their author) and `routine_drafts` (one unpublished draft per client, coaches only — clients have no policy). Publishing writes ordinary `habits`/`habit_schedules`, so completion history is untouched |
| `…0030_nutrition_plans` | `nutrition_plans` (one current plan per client: template, calories 1,200–5,000, gram targets, water goal, a snapshot of the scaled meals; read by the client and their coach, written by the coach) and `nutrition_checkins` (one per client per day: plan rating 1–5, protein hit, water, produce — no free text; written by the client for the last 2 days, read by their coach) |
| `…0031_nutrition_swaps` | `nutrition_plans.swaps` (jsonb object: template slot → swapped food id), so a plan reopens with the mentor's swaps. Additive |
| `…0032_nutrition_client_swaps` | `nutrition_plans.client_swaps` (the client's own swaps, kept apart from the mentor's) and a client update policy on their own plan, with a trigger that lets a client change only `client_swaps`, `meals` and `allergens` — never calories, macros, template, water goal, notes or the mentor's swaps |
| `…0033_nutrition_meal_times` | `nutrition_plans.meal_times` (jsonb array, one `HH:MM` or null per meal; null = default for that meal) so meals show on the client's daily timeline. The client-update guard now also blocks clients changing meal times. Additive |
| `…0034_nutrition_meal_checks` | `nutrition_meal_checks` (client, date, meal index): a client ticks a plan meal as eaten. Optional, not a commitment, no free text. Written and removed by the client for recent days only; read by the client and their coach |
| `…0035_nutrition_client_meal_times` | `nutrition_plans.client_meal_times` (jsonb array, ≤ 8): times the client moved meals to on their own timeline. The client may write it on their own plan row; the guard trigger still blocks every mentor-owned column, `meal_times` included |
| `…0036_more_exercises` | Adds 17 shared starter exercises (machines, cables, accessories) with written steps. Data only, idempotent |
| `…0037_home_workouts` | Adds 13 no-equipment exercises and five "Home:" workout templates built from them. Data only, idempotent |
| `…0038_preferred_coach` | `public_coaches` (public slug → coach account; RLS on, staff read only). The "Talk to a coach" form takes an optional preferred coach, who then owns the lead and gets the call task |
| `…0039_enroll_preferred_coach` | `provision_enrollment` assigns the coach picked on the Enroll form (`answers.preferredCoach`) as mentor; unknown or inactive coaches fall back to the default |
| `…0040_remove_client` | `set_client_active()` (administrator only): remove turns the login off, cancels scheduled installments and open subscriptions, removes from Crew chat; records kept. Restore turns the login back on |
| `…0041_zero_dollar_payments` | `payments.amount_cents` may be 0, so a discount that covers a whole payment no longer blocks provisioning |
| `…0042_mentor_collections` | Mentors can read payment rows for clients currently assigned to them (Finance → mentor view) |
| `…0043_outdoor_cardio` | Adds Outdoor walk, Outdoor run, Hike and Bike ride to the exercise library (data only) |
| `…0044_nutrition_edits` | `nutrition_plans.edits`: mentor hand edits (set amounts, removed lines); clients cannot change it |
| `…0045_client_todos` | `client_todos` (title, optional time, one date *or* weekdays) and `client_todo_checks` (to-do, date): a client's own to-dos on their timeline. Not commitments, never counted toward Daily Execution. Written, edited and ticked by the client only (ticks for recent days only); read by the client and their coach; the coach may delete one when making it a commitment |
| `…0046_home_equipment_workouts` | Adds 27 at-home exercises (12 resistance-band moves, 6 of them door-anchored; 7 dumbbell; 8 ab) with written steps, and eight "Home:" templates (dumbbell, band, dumbbell + band, abs). Data only, idempotent |

Totals: **60 tables, all with RLS enabled, 121 policies.** `users` = Supabase `auth.users`; `profiles` mirrors it.

## Conventions
- `uuid` PKs (`gen_random_uuid()`), `created_at`/`updated_at timestamptz` with an `updated_at` trigger.
- Instants are `timestamptz` (UTC). Calendar days are `date` in the **client's** time zone (`profiles.timezone`).
- Money is integer cents. Text columns have length checks. Enumerations are `check` constraints.
- Every client-owned row carries `client_id` (denormalised where needed) so RLS is a single indexed check.
  Triggers enforce that `client_id` matches the parent (e.g. completion ↔ habit, milestone ↔ goal).

## Access model
Helper functions in `public` (SECURITY DEFINER, empty search_path): `has_role`, `is_admin`, `is_staff`,
`is_assigned_mentor(client)`, `can_coach_client(client)` (admin or assigned mentor), `can_view_client(client)`
(self or coach), `is_my_mentor(mentor)`.

| Data | Client | Assigned mentor | Super admin |
|---|---|---|---|
| Own coaching data (habits, goals, check-ins, logs) | read/write own | read/write | all |
| Program content | read via `my_program_weeks()` | read/write | all |
| Session notes | `visibility='client'` only | all for assigned | all |
| Coaching sessions (incl. AI summary drafts) | — | read/write | all |
| Messages | own conversation, never drafts; can only set `read_at` | assigned | all |
| Progress photos | own | only if `shared_with_mentor` | only if shared |
| Client status, check-in acknowledgement | blocked by trigger | yes | yes |
| AI processing flag | only with a recorded consent | — | — |
| Payments / subscriptions | read own | **none** | read; writes only via service role (Stripe webhooks) |
| Roles, assignments, settings, flags | read own roles | read | write |
| Audit log | — | — (write via `write_audit_log()`) | read |
| Everything | `anon`: no access | | |

These rules are exercised by `tests/rls/rls.test.ts` (22 tests).

## Derived, not stored
The priority queue is computed from data on each request. Only the mentor's decisions are stored in
`priority_actions` (completed / snoozed / level override) keyed by a deterministic `priority_key`, so a
new event produces a new key and resurfaces automatically.

## Seed data
`supabase/seed.sql` is generated (`npm run db:seed:generate`) from `src/lib/demo/seed.ts` — the same five
fictional clients as demo mode. Dates shift to the load day. Local development only.

## Retention & deletion (design; workflows land in Phase 6)
- Account deletion: `data_requests` row → admin review → delete `auth.users` (client data cascades);
  payment records are retained for accounting with the client link nulled where law permits.
- Mentor profiles are `restrict`-referenced by assignments: reassign clients before deleting a mentor.
- Progress photos: client can delete any time; storage object removed with the row.
- `stripe_events` stores ids and types only, never payloads. Audit logs hold metadata, never content.
- Retention periods are configurable in `application_settings` (values to be decided with counsel).

## Backups
Supabase daily backups + PITR on the paid tier. Restore procedure and a tested restore are Phase 6 items.
