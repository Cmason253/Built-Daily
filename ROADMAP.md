# BUILT DAILY — Roadmap

## Phase 1 — Application foundation ✅ (2026-12-14)
- [x] Next.js 16 / TypeScript / Tailwind v4 project, BUILT DAILY design system
- [x] Auth architecture: Supabase (code path) + signed demo sessions; admin MFA gate; password reset
- [x] 7 migrations, 60 tables, RLS everywhere, storage buckets
- [x] Roles: super admin, mentor, client — DAL + RLS
- [x] Mentor Command Center: header stats, priority queue (done/snooze/override/message/profile), morning/afternoon/weekly review, schedule, tasks, client overview
- [x] Client profiles (mentor view): trends, pillars, goals, check-ins, notes (private/client), status, messages
- [x] Client app (mobile-first): home, training, goals, progress, mentor; bottom nav; log commitments; evening check-in; messaging
- [x] Five fictional demo clients at different stages; generated SQL seed
- [x] Tests: unit (23), RLS (16), e2e desktop + mobile (18)
- [x] Docs: README, CLAUDE, PRODUCT_SPEC, ARCHITECTURE, DATABASE, SECURITY, CHANGELOG, .env.example

## Phase 2 — Core coaching experience (next)
1. [x] Commitment builder: mentors create/edit recurring & one-time commitments, rest days, excuse/reschedule
2. [x] Program builder: edit the default 8-week template; per-client week customisation (lessons, assignments, links)
3. [x] Goal management: create/edit goals, milestones, weekly Big Three, mentor feedback
4. [x] Onboarding flow (10 steps) with agreement + consent records, mentor notification
5. [x] Assessments: onboarding / week 4 / week 8 forms + comparison charts
6. [x] Weekly session workspace: prep view, 5-part structure, private/client notes, summary approval
7. [x] Mentor settings UI: working hours, unavailable days, review times
8. [x] Supabase live verification: hosted project, migrations 1-15, seed, live isolation check 20/20, client + mentor apps end to end

## Phase 3 — Business operations
- [x] Public self-serve enrollment: application form, Stripe Checkout (test mode), verified webhooks, fixed installments, automatic account + program provisioning, onboarding pre-fill
- [x] Site public at https://www.built-daily.app (payments still in Stripe test mode)
- [x] Stripe sandbox keys + webhook configured on Vercel (checkout verified live; first paid test enrollment pending)
- [x] Sales tax on top of prices (Stripe Tax), behind `STRIPE_TAX_ENABLED`
- [ ] Stripe Tax: tax code, head office address and Washington registration (needs Corey + accountant)
- [x] Custom SMTP (Resend) so invite emails reach clients: hello@built-daily.app
- [x] Terms of Service, Privacy Policy, Consumer Health Data Privacy Policy, refund terms (drafts); refund terms approved by Corey 2026-12-15
- [ ] Attorney review of the legal pages, legal entity name and mailing address (needs Corey)
- [x] Marketing pages: About, Philosophy, Method, Mentorship, FAQ, Contact (form → CRM lead + admin task)
- [x] Lead CRM: Kanban pipeline (drag-and-drop + "Move to"), lead pages, activity log, follow-ups, conversion funnel
- [x] Apply-for-mentorship form → New lead + call task
- [x] Financial dashboard (collected vs contracted, failed, refunds, by month/program/client, conversion, workload) + CSV export

Remaining: discovery session workspace (paid discovery calls are off: direct enrollment chosen),
calendar & booking with buffers.

## Phase 4 — Client experience
- [x] Body stats (age, height, weigh-ins) and before/current progress photos (private, shareable, consent, deletion)
- [x] Community group chat (BUILT DAILY Crew): opt-in, display names, photos (metadata stripped), tapbacks, reports, moderation; admin can close it
~~Workout builder & exercise library, PRs~~ (done: /mentor/workouts, client plan card, Training logger), ~~nutrition plans + daily nutrition check-in~~ (done: calorie-scaled meal templates), lifestyle logging, real-time messaging + attachments +
templates, progress photos (signed URLs, consent, deletion), progress reports, resources, PWA install/offline.

## Phase 5 — Automation & AI
Done: hourly job with idempotency, reminder emails respecting quiet hours/Shabbat via Resend, admin Automations page, client opt-out.
Done: Daily Routine Builder (drag-and-drop week editor, template library, apply to many clients, preview, publish from a date with history preserved) and consent-gated **AI routine drafts** (Claude; draft-only).
Next: in-app notification bell, weekly client summary, week-4/week-8 reminders, AI morning briefing, weekly summaries, session prep — consent-gated, labelled drafts.

## Phase 6 — Production hardening
Security review, CSP nonces, shared rate limiter, account deletion/export, retention jobs, accessibility
audit, performance, backup restore test, Vercel deployment (on approval).

## Known issues (Phase 1)
- Supabase adapter not yet exercised against a live project (no credentials in this environment).
- Demo data lives in memory and resets on restart; one dev server per folder (Next.js 16 rule).
- Review checklist progress is stored in the browser (localStorage), not the database.
- Client layout and page each load the client's data (small duplicate query; cache in Phase 2).
- `notFound()` on streamed routes returns HTTP 200 with a noindex not-found page (Next.js streaming behaviour).
- Rate limiter is per-instance; CSP uses `'unsafe-inline'`.
- Marketing site is the home page plus `/enroll`; About, FAQ, Contact, Terms and Privacy pages are still to come. Discovery sessions are not offered (direct enrollment only, per Corey).
- Revenue figures are from seeded fictional payments; MRR is $0 until memberships launch.
