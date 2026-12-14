# CLAUDE.md — working rules for this repository

@AGENTS.md

BUILT DAILY is a mentorship platform handling sensitive personal data. Read PRODUCT_SPEC.md,
ARCHITECTURE.md and SECURITY.md before changing anything non-trivial.

## Non-negotiables

- Authorization lives in **two** places: the DAL (`src/lib/dal/*`) and Postgres RLS. Never add a data
  path that skips the DAL, and never add a table without RLS (migration 6 fails if you do).
- Denied access renders `notFound()` — never reveal whether another client's record exists.
- No secrets in code. No service-role key in anything that can reach the browser.
- Never log message bodies, check-in text, assessment scores, notes, photos or payment details.
  Log the operation and an id, nothing else.
- Private mentor notes (`visibility = 'private'`) never reach a client query.
- No mental-health inference, risk scores, diagnoses or shame/streak mechanics. Priorities are
  administrative ("missed 2 check-ins"), not clinical.
- AI output is always a draft, labelled, requires mentor approval, requires client consent, and treats
  client text as untrusted input.
- Do not activate live payments, send real client communications, deploy publicly, or run
  irreversible database changes without explicit approval from Corey.
- Fictional data only in seeds and tests (`@demo.builtdaily.test`).
- Every visible button must work. No placeholder buttons in finished features.

## How the code is organised

- `src/lib/domain/*` — pure functions (dates, completion math, priorities). Unit-test here first.
- `src/lib/repo/*` — `Repository` interface with `demo` (in-memory) and `supabase` implementations. Keep them in step.
- `src/lib/dal/*` — server-only; resolves the viewer, checks access, shapes view models.
- `src/server/*-actions.ts` — server actions: zod-validate → authorize → mutate → audit → revalidate.
- Dates: `DateKey` (YYYY-MM-DD in the **client's** time zone) for days; ISO UTC for instants.

## Before you finish a change

```bash
npm run test:all
```

Update CHANGELOG.md, and ROADMAP.md if scope moved. Changing the demo seed? Run `npm run db:seed:generate`.
Changing the schema? Add a new migration file (never edit an applied one), update DATABASE.md, and add
RLS tests in `tests/rls/`.
