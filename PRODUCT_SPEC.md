# BUILT DAILY — Product Specification (condensed)

The full master specification (sections 1–30) was provided by Corey Mason on 2026-12-14. This file is the
working summary; when in doubt, the master spec wins.

## Product
Premium online mentorship and personal development platform. Eight-week private mentorship across three
pillars — **Mind** (discipline, resilience, habits), **Body** (strength, consistency, well-being),
**Purpose** (career, business, direction). Audience: entrepreneurs, business owners, career professionals,
busy parents. Private mentorship serves men and women.

**Guiding principle:** Automate the administration. Personalize the mentorship.

## Brand
BUILT DAILY · MIND. BODY. PURPOSE. · Better is built daily. Dark, premium, restrained.
Palette: bg #0D0D0D, surface #151515, card #1C1C1C, text #F5F5F5 / #9B9B9B, accent #C5A76D, border #2C2C2C.
No generic fitness-influencer aesthetics.

## Roles
- **Super administrator** (founder): everything — clients, mentors, finance, templates, settings, flags.
- **Mentor**: assigned clients only — progress, messaging, plans, notes, accountability, scheduling, tasks.
- **Client**: own data only — dashboard, program, accountability, fitness, goals, messaging, calendar, payments, reports.

## Products (configurable, never hardcoded in business logic)
| Product | Price |
|---|---|
| Discovery Session (45 min, paid before booking, creditable toward enrollment) | $75 |
| Eight-Week Private Mentorship | $2,000 full · 2 × $1,050 · 8 weekly × $275 |
| Brotherhood membership (feature-flagged off) | $199/month |

## Most important screen: Mentor Command Center
Answers at a glance: who needs me today, who's falling behind, upcoming sessions, unread messages,
who needs encouragement, who completed their commitments, outstanding admin tasks. Built around two short
daily reviews (7:30 AM, 4:30 PM) plus Sunday weekly prep; Saturday unavailable; configurable.

Priority triggers (administrative, never clinical): check-in requested, ≥2 missed check-ins, unread
messages, session within 24h, overdue assessment, missed workout, low recent consistency (encouragement),
commitments complete (recognition), graduation approaching, outstanding payment (admin only), manual tasks.
Each item: client, reason, level, recommended action, time outstanding, Done / Snooze / Profile / Message,
plus manual level override.

## Accountability rules
- Only commitments scheduled for a day count toward that day.
- Rest days, excused and rescheduled items are excluded, not failed.
- Today counts what's done so far; no streaks, no shame mechanics.
- Faith/spiritual commitments are opt-in per client; never required.
- Nutrition and weight features can be turned off per client.

## Hard rules (verbatim intent from the master spec)
- Clients can never access another client's information — enforced in app **and** database.
- Private mentor notes are separate from client-visible notes.
- No mental-health inference, clinical risk scores, diagnoses or medical treatment advice.
- AI is consent-gated (AI-assisted planning is part of the required onboarding agreement, not a separate opt-in; a client who asks can have it turned off by request), labelled, draft-only, human-approved, and can be disabled globally and per client.
- Not an emergency or crisis service; messaging isn't continuously monitored; crisis resources shown.
- No HIPAA or legal-compliance claims without review. Assess WA My Health My Data Act before launch.
- No raw card data. Stripe Checkout + verified webhooks. Installments stop after the agreed count.
- No live payments, real client communications, public deployment or irreversible DB changes without explicit approval.
- Fictional data only in development. No non-functional placeholder buttons in completed features.
- No custom video infrastructure; no automatic session recording.

## Phases
See ROADMAP.md.
