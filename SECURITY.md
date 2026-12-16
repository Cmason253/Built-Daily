# BUILT DAILY — Security & Privacy

This app holds sensitive personal information (habits, reflections, body measurements, photos, career
goals, payments). Security is a core requirement.

**Compliance position:** BUILT DAILY makes **no** HIPAA or legal-compliance claims. Before production
launch, review with counsel: Washington My Health My Data Act (likely applicable to fitness, body and
well-being data), CAN-SPAM/TCPA for reminders, consumer-protection rules for coaching agreements and
auto-renewals, and state privacy laws of clients' residences. The onboarding agreement texts
(`src/lib/domain/agreements.ts`: coaching agreement, privacy notice, coaching scope, communication,
AI consent) are **draft wording** and must be reviewed by an attorney before launch. Each acceptance is
stored in `consent_records` with the document version, so revised wording can be re-accepted.

**Scope:** nonclinical coaching and personal development — not psychotherapy, medical treatment or an
emergency service. Crisis resources (988, 911) are shown in the footer and on the client's mentor page.

## Controls in place (Phase 1)

| Area | Control |
|---|---|
| Authorization | Checked in the DAL on every read/write **and** by Postgres RLS. Denials return 404. |
| Cross-client access | RLS on all 60 tables; consistency triggers stop `client_id` spoofing; tested. |
| Authentication | Supabase Auth (email verification, password reset, ≥12-char passwords); JWT verified server-side with `getClaims()`. |
| Admin MFA | Super admins without AAL2 are redirected to `/auth/mfa` (TOTP). Mentors and clients use password only (owner's decision; mentors see only assigned clients and never Finance). Deactivated accounts (`profiles.deactivated_at`) are treated as signed out and their roles stop counting in RLS. |
| Demo sessions | HMAC-SHA256 signed cookie, 8h expiry, httpOnly, SameSite=Lax, Secure in production. Demo mode refuses to run in production unless explicitly allowed. |
| Input validation | zod on every server action; DB check constraints as a second layer. |
| Rate limiting | Sign-in, password reset and demo sign-in. |
| Private notes | `visibility='private'` never selectable by the client role (RLS). |
| Payments | No card data stored. Payment rows writable only by service role (future verified webhooks). Mentors cannot see payments. |
| AI | Disabled by flag. Per-client flag can only be turned on with a recorded consent (DB trigger). |
| Messages | Drafts invisible to clients; clients can't edit bodies. |
| Audit | `write_audit_log()` records actor (from JWT), action, entity — never content. Admin-read only. |
| Logging | Errors log the operation name, not payloads. |
| Headers | CSP, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, HSTS (prod), `no-store` on app pages. |
| Storage | Private buckets; object paths prefixed by owner id; signed URLs (Phase 4 UI). |
| Secrets | Env only; `.env*` git-ignored; service-role key is server-only. |
| Search engines | App is `noindex`. |

## Tests
- `tests/unit/auth.test.ts` — token tampering/expiry, access rules, rate limiter.
- `tests/rls/rls.test.ts` — 52 database authorization tests (payment alerts: service role only, one task per Stripe object; public contact form: signed-out visitors can only call the validated, throttled function and can read nothing back; audit never stores the message; community chat: non-members and signed-out users read nothing, members see display names only and never other clients' records, no spoofed authors or backdating, no edits, photo paths locked to the author's folder, own-only reactions, idempotent reports, muted/removed rules, admin-only close; public enrollment: applications admin-read only, only the server (service role) can provision accounts or record payments, idempotent provisioning, installment retry matching, webhook event claims, refunds; API role grants: no TRUNCATE for signed-in users, no anon table access; program template admin-only writes, private week notes hidden from clients, week-item completion ownership, self-assessment submission rules, onboarding ownership, completion checks, mentor busy-time privacy, booking rules, isolation, private notes, payments, role escalation, status/ack guards, AI consent, drafts, double booking, audit, RLS coverage).
- `tests/unit/community.test.ts` — photo sanitiser strips EXIF/GPS and comments, rejects non-JPEG/corrupt files; chat grouping helpers.
- `tests/unit/enrollment.test.ts` — application validation (honeypot, terms, limitations acknowledgement), webhook signatures, fulfillment idempotency and failure handling.
- `tests/e2e/app.spec.ts` — forged cookie rejected, signed-out redirects, client blocked from mentor area.

## Known gaps / to do before production
1. **Supabase path not tested live** — run the RLS + e2e suites against a real Supabase project.
2. **Rate limiter is in-memory per instance** — move to Upstash/Redis or Supabase before multi-instance deploy.
3. **CSP allows `'unsafe-inline'` scripts** — switch to nonces (Phase 6).
4. **Account deletion and data export** — tables exist (`data_requests`); self-service flows are Phase 6.
5. **Session expiry policy** in Supabase (inactivity timeout, refresh token rotation) — configure at project setup.
6. **Stripe webhook signature verification** — done: `verifyWebhook` rejects unsigned, tampered and wrongly-signed events (`tests/unit/enrollment.test.ts`); events are claimed once in `stripe_events`. Card data never reaches BUILT DAILY (Stripe Checkout).
7. **Retention periods** — decide with counsel; enforce via scheduled job.
8. **Backups** — verify a restore before launch.
9. **Penetration test / dependency audit** — Phase 6.

## Reporting
Security issues: contact the founder directly. Do not open public issues containing client data.
