# Going live with real payments

Status: **planned, not started.** The site is public; Stripe is in sandbox (test) mode.
Nothing in this file is done until it is checked off and Corey has given the final go-ahead.

## 1. Blockers (must be done before any real payment)

| # | Item | Owner | Why it blocks |
|---|---|---|---|
| 1 | ✅ Domain: www.built-daily.app (built-daily.app redirects); site, sign-in links and sandbox webhook use it | Done | Email needs a domain you own; a stable public address for clients |
| 2 | ✅ Email: Resend sends from `BUILT DAILY <hello@built-daily.app>` via Supabase SMTP; all auth emails branded; limit 60/hour; test invite accepted | Done | Clients get their welcome and password emails |
| 3 | 🟡 Admin account moved to Corey's real email (super admin + mentor, two-factor kept, demo password retired). Demo client accounts still to delete after Corey confirms he can sign in | Claude, after Corey confirms | Demo data must not mix with real client data. Deletion is permanent |
| 4 | Legal business name + mailing address added to Terms / Privacy / Health Data pages | Corey → Claude | Required on consumer contracts and the Washington health-data policy |
| 5 | Attorney review of Terms, Privacy, Consumer Health Data policy and coaching agreement | Corey | Drafts are not legal advice |
| 6 | Stripe live activation: business details, bank account, identity check, statement descriptor "BUILT DAILY" | Corey | Stripe will not pay out until activated |
| 7 | Sales tax decision with accountant (taxable? registered in WA? tax code) | Corey | Tax is added on top only when `STRIPE_TAX_ENABLED=true` and a registration is active |

## 2. Should-do before launch

- Login and form rate limits backed by the database (current limiter is per-server; Vercel runs many).
- Stripe Settings → Customer emails: turn on successful-payment and refund receipts (free).
- Stripe Radar rules: block payments where CVC or ZIP checks fail.
- Supabase Pro ($25/mo) for daily backups and point-in-time recovery once real clients exist.
- Make the GitHub repository private.

## 3. Cutover (about 30 minutes, done together)

1. **Stripe (live mode):** create a restricted key `rk_live_…` with Checkout Sessions, Customers, Subscriptions = write;
   Invoices, PaymentIntents, Charges = read.
2. **Stripe (live mode):** create a webhook to `https://www.built-daily.app/api/stripe/webhook` (no bypass needed: production is public)
   with the same 8 events as the sandbox:
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`,
   `invoice.paid`, `invoice.payment_failed`, `charge.refunded`, `charge.dispute.created`, `radar.early_fraud_warning.created`.
3. **Vercel (Production):** replace `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` with the live values; (`NEXT_PUBLIC_SITE_URL` is already `https://www.built-daily.app`); set `STRIPE_TAX_ENABLED` / `STRIPE_TAX_CODE` per item 7. Redeploy.
4. **Supabase:** site URL and redirect list already use www.built-daily.app.
5. **Smoke test with a real card:** enroll as a fictional-name test with Corey's own email, pay $800, confirm:
   account created, welcome email received, onboarding opens, "Welcome" task in the Command Center, payment in Stripe.
   Then refund it in Stripe and confirm the refund is recorded.
6. Corey's explicit go-ahead → announce.

## 4. Rollback

Swap the two Stripe keys in Vercel back to the sandbox values and redeploy (2 minutes). Enrollment keeps working in
test mode; no live charges are possible. Live webhooks stop arriving because the live key is no longer used.

## 5. After launch

- First week: check the Command Center payment tasks daily (failed payments, disputes, fraud warnings).
- Remove the sandbox webhook's Vercel bypass secret (Vercel → Deployment Protection) once no longer needed.
- Revoke the Vercel and Supabase access tokens used during setup.
