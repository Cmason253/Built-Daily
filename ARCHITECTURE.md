# BUILT DAILY — Architecture

> Guiding principle: **Automate the administration. Personalize the mentorship.**

## 1. System overview

```
                ┌───────────────────────── Vercel ─────────────────────────┐
 Browser/PWA ──▶│ Next.js 16 (App Router)                                   │
                │  src/proxy.ts ........ coarse route gate (session present?)│
                │  Server Components ... read via Data Access Layer (DAL)    │
                │  Server Actions ...... validated writes (zod) via DAL      │
                │  Route Handlers ...... webhooks (Stripe), cron (Phase 5)   │
                └──────────────┬───────────────────────────────┬────────────┘
                               │ anon key + user JWT (RLS)     │ service role (server-only:
                               ▼                               ▼  webhooks, cron, admin jobs)
                ┌──────────────────────── Supabase ────────────────────────┐
                │ Auth (email+password, email verification, TOTP MFA)       │
                │ Postgres + Row Level Security (deny by default)           │
                │ Storage (private buckets, short-lived signed URLs)        │
                └───────────────────────────────────────────────────────────┘
 External (later phases): Stripe Checkout + webhooks · Resend email · Anthropic Claude (consented via the onboarding agreement)
```

## 2. Runtime modes

| Mode | When | Auth | Data |
|---|---|---|---|
| **Demo** | `BUILT_DAILY_DATA_MODE=demo` (default when Supabase env vars are absent, never allowed when `NODE_ENV=production` unless `BUILT_DAILY_ALLOW_DEMO_IN_PRODUCTION=true`) | HMAC-signed, httpOnly demo session cookie; pick a fictional account | In-memory store seeded from `src/lib/demo/seed.ts`; resets on restart |
| **Supabase** | `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY` set | Supabase Auth via `@supabase/ssr` cookies | Postgres via supabase-js with the user's JWT, so RLS applies to every query |

Both modes go through the same **Data Access Layer** (`src/lib/dal/*`). The DAL:

1. Resolves the viewer (`getViewer()`), redirecting to `/login` when absent.
2. Enforces application-level authorization (`assertCanViewClient`, `assertCoach`, `assertAdmin`).
3. Loads raw rows from a `Repository` (`demo` or `supabase` implementation).
4. Hands rows to pure domain functions (`src/lib/domain/*`) that compute completion %, program week, the priority queue, etc.

Authorization is therefore enforced **twice** in Supabase mode: the DAL refuses the request, and RLS would refuse it anyway.

## 3. Source layout

```
src/
  app/
    (marketing)/          public site (Phase 1: home; rest Phase 3)
    login/                sign-in (Supabase or demo account picker)
    mentor/               desktop-first Mentor Command Center (mentor + super_admin)
      clients/[clientId]/ client profile
    client/               mobile-first client app with bottom nav
    api/                  route handlers (health; Stripe webhook in Phase 3)
  components/
    ui/                   shadcn/ui-style primitives (owned source, Radix-based)
    brand/                logo, wordmark
    mentor/ client/       feature components
  lib/
    config/               env parsing (zod), runtime mode
    auth/                 session (demo HMAC cookie / Supabase), viewer, guards
    dal/                  data access layer – the only thing pages call
    repo/                 Repository interface + demo + supabase implementations
    domain/               pure business logic (no I/O) – unit tested
    demo/                 fictional seed data generator
    supabase/             server/browser client factories
  proxy.ts                route gate
supabase/
  migrations/             version-controlled SQL (schema + RLS)
  seed.sql                generated from the demo seed (local only)
  tests/                  RLS authorization tests (run on real Postgres)
tests/
  unit/                   vitest
  e2e/                    playwright (desktop + mobile viewports)
```

## 4. Key decisions (ADRs)

**ADR-001 — Cache Components disabled.** Next 16 scaffolds `cacheComponents`. Every authenticated screen is per-user and sensitive; we render dynamically per request and do not cache client data on the server. Revisit for the public marketing pages in Phase 3.

**ADR-002 — Demo mode instead of requiring Supabase on day one.** Lets the founder click through the product immediately and lets CI run end-to-end tests without secrets. Guarded so it cannot silently run in production.

**ADR-003 — Business logic is pure and shared.** Priority queue, completion math and program timeline are pure functions of rows + `now`. Same code in both modes; fully unit tested.

**ADR-004 — Priority queue is derived, not stored.** Items are computed on each load from rules. Only the mentor's *decisions* are stored (`priority_actions`: completed / snoozed / level override), keyed by a deterministic `priority_key` (`clientId:trigger:bucket`). Manual priorities are `mentor_tasks` linked to a client.

**ADR-005 — Roles in `user_roles`, not in JWT claims we trust blindly.** RLS helper functions in a non-exposed `app_private` schema (`SECURITY DEFINER`, empty `search_path`) look up roles and assignments.

**ADR-006 — Times.** All instants stored as `timestamptz` (UTC). "Day" concepts (habit dates, check-ins) are stored as `date` in the **client's** time zone. The mentor dashboard renders in the mentor's time zone.

**ADR-007 — No shame mechanics.** Completion % only counts commitments actually scheduled that day; excused items and rest days leave the denominator. No streak-loss penalties.

**ADR-008 — Non-clinical by construction.** Priority triggers are behavioural/administrative only (missed check-in, overdue assessment, unread message). No risk scores, no inference of mental state. Copy says "needs check-in", never anything diagnostic.

**ADR-009 — shadcn/ui as owned source.** Components live in `src/components/ui` (Radix + cva + tailwind-merge). No runtime dependency on a registry.

## 5. Route & navigation map

| Route | Audience | Phase |
|---|---|---|
| `/` | public | 1 (hero, pillars, CTA) |
| `/about`, `/philosophy`, `/mentorship`, `/method`, `/discovery`, `/apply`, `/faq`, `/contact`, `/privacy`, `/terms` | public | 3 |
| `/login` | public | 1 |
| `/mentor` | mentor, super_admin | 1 — Command Center |
| `/mentor/clients` | mentor, super_admin | 1 |
| `/mentor/clients/[clientId]` | assigned mentor, super_admin | 1 |
| `/mentor/pipeline`, `/mentor/calendar`, `/mentor/messages`, `/mentor/finance`, `/mentor/settings` | | 2–5 |
| `/client` (Home) | client | 1 |
| `/client/training`, `/client/goals`, `/client/progress`, `/client/mentor` | client | 1 (read views), 4 (full) |

## 6. External services & credentials

| Service | Needed for | Env vars | Status |
|---|---|---|---|
| Supabase | auth, DB, storage | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only) | Code path written; needs a project to integration-test |
| Stripe | payments | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Phase 3 (test mode only until approved) |
| Resend | email | `RESEND_API_KEY`, `EMAIL_FROM` | Phase 5 |
| Anthropic (Claude) | AI routine drafts | `ANTHROPIC_API_KEY` | Optional; client must have accepted the AI-assisted planning agreement; output is always a mentor-reviewed draft |
| Vercel | hosting, cron | project settings | Phase 6 — no public deploy without approval |
