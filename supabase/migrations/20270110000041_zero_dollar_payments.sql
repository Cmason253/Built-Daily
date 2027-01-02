-- BUILT DAILY — 0041 Allow $0 payments
-- A discount code can cover a whole payment (e.g. $300 off the first $275 installment). Stripe then
-- reports a paid $0 invoice. The original check (amount_cents > 0) made provisioning fail for that
-- client, so they paid but got no account. A recorded payment may now be $0; plans still need a price.
alter table public.payments drop constraint if exists payments_amount_cents_check;
alter table public.payments add constraint payments_amount_cents_check check (amount_cents >= 0);
