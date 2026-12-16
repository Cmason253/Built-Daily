# BUILT DAILY

**MIND. BODY. PURPOSE.** — Better is built daily.

Private mentorship platform for BUILT DAILY (founder: Corey Mason). Mentor Command Center, client
accountability app, and (in later phases) marketing site, CRM, payments, scheduling and automation.

> Nonclinical coaching and personal development. Not psychotherapy, medical treatment or an emergency service.

**Status:** Phase 1 (foundation) complete. See [ROADMAP.md](ROADMAP.md) and [CHANGELOG.md](CHANGELOG.md).

## Quick start (demo mode — no accounts or keys needed)

Requires Node.js 20.9+ (22 recommended).

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000 → **Client login** → pick an account. Demo data is fictional, in memory,
and resets when the server restarts.

| Account | What it shows |
|---|---|
| **Corey Mason** — founder, super admin + mentor | Command Center, priority queue, two daily reviews, all 5 clients, finance snapshot |
| Marcus Reed — week 6 | Roofing company owner, steady, optional faith commitment enabled |
| Danielle Ortiz — week 3 | Requested a mentor check-in, unread messages, weight tracking turned off |
| James Whitaker — week 2 | Falling behind: missed check-ins and a missed workout |
| Priya Nair — week 4 | Week-4 assessment overdue, Central time zone |
| Tom Becker — week 8 | 96% consistency, approaching graduation, a failed installment |
| Alex Morgan — new client | Just paid; walks through the 10-step onboarding (agreements, intake, goals, session booking). Mountain time zone. Resets when the server restarts |

## The mentor's daily rhythm (two short reviews)

1. **Morning review (7:30 AM)** — open `/mentor`. The priority queue tells you who needs you; the
   Morning Review checklist walks through yesterday's commitments, overnight messages and check-in
   requests. Mark items done, snooze, message or open the profile in one click.
2. **Afternoon review (4:30 PM)** — respond to outstanding messages, finish follow-ups, update notes.
3. **Weekly prep (Sunday)** — weekly summaries, goals, next week's commitments.

Saturdays are unavailable by default; hours and days are stored per mentor in `mentor_settings`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on :3000 |
| `npm run build` / `npm start` | Production build / serve (demo mode needs `BUILT_DAILY_ALLOW_DEMO_IN_PRODUCTION=true`) |
| `npm run typecheck` / `npm run lint` | TypeScript / ESLint |
| `npm run test:unit` | Domain logic, auth tokens, access rules (Vitest) |
| `npm run test:db` | Spins up a throwaway PostgreSQL 15+, applies all migrations, runs Row Level Security tests |
| `npm run test:e2e` | Playwright, desktop + mobile, against a demo-mode dev server on :3100 |
| `npm run test:all` | Everything above |
| `npm run db:seed:generate` | Regenerates `supabase/seed.sql` from the demo data |

`test:db` needs PostgreSQL server binaries (`initdb`, `pg_ctl`) on the PATH or under `/usr/lib/postgresql/*/bin`.
`test:e2e` needs Playwright's Chromium (`npx playwright install chromium` on a fresh machine). Stop any
other `next dev` in this folder first — Next.js allows one dev server per project directory.

## Supabase mode (real auth + database)

**Verified live (2026-12-14)** against the hosted project "Built Daily": migrations 1-15 applied, fictional
demo data loaded, `npm run test:live` 20/20 (cross-client isolation through the real API), and the client
and mentor apps run end to end (sign-in, MFA, Command Center, client screens, saving).

### Hosted project (current setup)
- Migrations are applied in order and recorded in `supabase_migrations.schema_migrations`, so the Supabase
  CLI (`supabase db push`) sees them as applied.
- The demo accounts on the hosted project use a **generated** password, not the local one below (the repo
  is public). Ask Corey for it; never commit it.
- Auth settings: public sign-up **off** (client accounts are created after payment), minimum password
  length 12, TOTP MFA on, redirect allow-list `http://localhost:3000/**` plus each deployed domain.
- `.env.local` / Vercel: `BUILT_DAILY_DATA_MODE=supabase`, `NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Supabase dashboard > Project Settings > API). The app does not need the service-role key.
- Live isolation check: `BUILT_DAILY_LIVE_TEST_PASSWORD=... npm run test:live` (reads the two Supabase
  variables from the environment). Never run it against a production project.

### Local Supabase (Docker)

1. Install the Supabase CLI and Docker, then `supabase init` (keep the existing `supabase/` folder) and `supabase start`.
2. `supabase db reset` — applies `supabase/migrations/*` and `supabase/seed.sql` (fictional accounts;
   local password `builtdaily-local-dev`). **Never seed a production database.**
3. Copy `.env.example` to `.env.local`; set `BUILT_DAILY_DATA_MODE=supabase`,
   `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from `supabase status`.
4. Enable TOTP MFA in Supabase Auth. The founder account is forced through `/auth/mfa` (AAL2) before admin access.
5. Set the Auth redirect URL to `http://localhost:3000/auth/callback`.

## Online enrollment (Stripe)

`/enroll` lets a new client apply and pay; the verified Stripe webhook then creates their account, program,
payment schedule and onboarding (pre-filled from the application) and gives the mentor a "Welcome" task.
In demo mode the payment step is simulated. In Supabase mode it needs, on the server only:

| Variable | Value |
|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API keys → `service_role` (Secret) |
| `STRIPE_SECRET_KEY` | Stripe **sandbox** restricted key `rk_test_…` (recommended) or secret key `sk_test_…` (Secret). Restricted-key permissions: Checkout Sessions write, Customers write, Subscriptions write, Invoices read, PaymentIntents read, Charges read |
| `STRIPE_WEBHOOK_SECRET` | Signing secret `whsec_…` of the webhook endpoint below (Secret) |
| `STRIPE_TAX_ENABLED` | `true` to have Stripe Tax add sales tax on top of prices (Config). Turn on only after Stripe Tax has a head office address and an active registration (e.g. Washington); otherwise Stripe collects $0 |
| `STRIPE_TAX_CODE` | Product tax code, e.g. `txcd_20060045` (Training Services – Live Virtual). Choose with your accountant (Config) |
| `NEXT_PUBLIC_SITE_URL` | The public site address, e.g. `https://app.builtdaily.com` |
| `ANTHROPIC_API_KEY` | Optional. Claude API key (console.anthropic.com → API keys) for **AI routine drafts** in the Routine Builder (Secret). Without it the AI button explains it isn't set up. Only clients who consented to AI processing are eligible; drafts are never published automatically |

Stripe webhook endpoint: `https://<site>/api/stripe/webhook`, events `checkout.session.completed`,
`checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `invoice.paid`,
`invoice.payment_failed`, `charge.refunded`, `charge.dispute.created`, `radar.early_fraud_warning.created`.
Disputes, fraud warnings and failed delayed payments create a high-priority task for the administrator.
On a Vercel deployment with Deployment Protection, append `?x-vercel-protection-bypass=<secret>` from
Vercel → Settings → Deployment Protection → Protection Bypass for Automation.

Live keys are refused unless `BUILT_DAILY_ALLOW_LIVE_PAYMENTS=true`. Invite emails use Supabase's built-in
mailer until custom SMTP (Resend) is configured; the built-in mailer only delivers to project members.

## Reminders (hourly job)

`/api/cron/automations` runs the reminders. Supabase **pg_cron** calls it hourly with a bearer token.
Secrets live in Supabase Vault, never in the repo: `built_daily_cron_token` (the token pg_cron sends) and
`built_daily_resend_api_key` (Resend API key). `CRON_SECRET` / `RESEND_API_KEY` env vars override them.
Schedule (run once in the SQL editor, with the token already in Vault):

```sql
select cron.schedule('built-daily-automations', '5 * * * *', $$
  select net.http_post(
    url := 'https://www.built-daily.app/api/cron/automations',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'built_daily_cron_token'), 'Content-Type', 'application/json'),
    timeout_milliseconds := 60000)
$$);
```

Commitment reminders (push at a commitment's reminder time) run every 5 minutes from a second job:

```sql
select cron.schedule('built-daily-commitment-reminders', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://www.built-daily.app/api/cron/commitment-reminders',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'built_daily_cron_token'), 'Content-Type', 'application/json'),
    timeout_milliseconds := 60000)
$$);
```

Push notifications sign with a VAPID key pair: the public key is the `push.vapid_public_key`
application setting (or `NEXT_PUBLIC_VAPID_PUBLIC_KEY`), the private key is Vault secret
`built_daily_vapid_private_key` (or `VAPID_PRIVATE_KEY`).

Everything starts off and in **Preview** (client reminders go to the administrator). Switch to Live under
Automations only when you're happy with what clients will get.

## Documentation

- [PRODUCT_SPEC.md](PRODUCT_SPEC.md) — what we're building and the rules that don't bend
- [ARCHITECTURE.md](ARCHITECTURE.md) — system design and decisions (ADRs)
- [DATABASE.md](DATABASE.md) — schema, ownership, RLS model, retention
- [SECURITY.md](SECURITY.md) — threat model, controls, open items
- [ROADMAP.md](ROADMAP.md) — phases, done / next / known issues
- [CLAUDE.md](CLAUDE.md) — working rules for AI-assisted development
