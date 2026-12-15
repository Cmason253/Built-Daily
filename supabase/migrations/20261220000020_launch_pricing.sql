-- Launch pricing for the eight-week mentorship (approved by Corey, 2026-12-15).
-- Regular price $1,600; launch price $800 paid in full. Installments keep the same
-- small premium ratio as before (~5% for two payments, ~10% for eight).
-- Data-only change: existing payments and enrollments keep the amounts they agreed to.
update public.payment_plans set total_amount_cents = 80000, installment_amount_cents = 80000
  where id = '00000000-0000-4000-9000-000000000022';
update public.payment_plans set total_amount_cents = 84000, installment_amount_cents = 42000
  where id = '00000000-0000-4000-9000-000000000023';
update public.payment_plans set total_amount_cents = 88000, installment_amount_cents = 11000
  where id = '00000000-0000-4000-9000-000000000024';
