# Changelog

## [0.1.0] — 2026-12-14 — Phase 1: Application foundation

### Added
- Project: Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind v4, Radix, Lucide, Recharts, zod, Supabase SSR.
- Design system: BUILT DAILY dark palette, typography, cards, badges, progress rings, charts, empty/loading/error states.
- Auth: Supabase password sign-in, reset, callback, admin TOTP MFA gate; HMAC-signed demo sessions; proxy gate; rate limits.
- Database: 7 migrations (60 tables, RLS on all, 121 policies, guard triggers, exclusion constraint against double booking, private storage buckets, 15 disabled automation defaults, feature flags all off).
- Mentor Command Center: stats, priority queue with done/undo/snooze/level override/message/profile, morning & afternoon review checklists, weekly prep, 7-day schedule, tasks, client overview (desktop table, mobile cards).
- Client profile (mentor): 14-day completion, pillar breakdown, goals, assessments, check-ins with acknowledge, private/client notes, status, messages.
- Client app: home with today's commitments by pillar, log/undo, evening check-in with mentor request, training, goals, progress, mentor messaging with non-emergency notice and crisis resources.
- Five fictional demo clients; `supabase/seed.sql` generator with date shifting.
- Tests: 23 unit, 16 RLS (real PostgreSQL), 18 e2e (desktop + mobile). Scripts for each.
- Docs: README, CLAUDE, PRODUCT_SPEC, ARCHITECTURE, DATABASE, SECURITY, ROADMAP, .env.example.
