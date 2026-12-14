-- BUILT DAILY — 0005 Products, payments, CRM, discovery sessions
-- Card data is never stored: Stripe Checkout holds it. Payment rows are written only by the
-- server (verified Stripe webhooks, service role). Amounts are integer cents.

create table public.products (
  id                 uuid primary key default gen_random_uuid(),
  sku                text not null unique check (sku ~ '^[a-z0-9-]{2,64}$'),
  name               text not null,
  kind               text not null check (kind in ('discovery_session','mentorship','membership','custom')),
  description        text,
  program_id         uuid references public.coaching_programs (id) on delete set null,
  feature_flag_key   text references public.feature_flags (key) on delete set null,
  is_active          boolean not null default true,
  stripe_product_id  text unique,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create trigger products_updated_at before update on public.products
  for each row execute function app_private.set_updated_at();

create table public.payment_plans (
  id                        uuid primary key default gen_random_uuid(),
  product_id                uuid not null references public.products (id) on delete cascade,
  name                      text not null,
  kind                      text not null check (kind in ('one_time','installments','subscription')),
  total_amount_cents        integer check (total_amount_cents > 0),
  installment_count         smallint check (installment_count between 1 and 52),
  installment_amount_cents  integer check (installment_amount_cents > 0),
  billing_interval          text check (billing_interval in ('week','month')),
  currency                  text not null default 'usd' check (currency ~ '^[a-z]{3}$'),
  credits_discovery_fee     boolean not null default false,
  is_custom                 boolean not null default false, -- custom arrangement for one client
  custom_for_client_id      uuid references public.profiles (id) on delete cascade,
  stripe_price_id           text unique,
  is_active                 boolean not null default true,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  check (kind <> 'installments' or (installment_count > 1 and installment_amount_cents is not null and billing_interval is not null)),
  check (kind <> 'subscription' or billing_interval is not null),
  check (not is_custom or custom_for_client_id is not null)
);
create trigger payment_plans_updated_at before update on public.payment_plans
  for each row execute function app_private.set_updated_at();

create table public.promotions (
  id                uuid primary key default gen_random_uuid(),
  code              text not null unique check (code ~ '^[A-Z0-9_-]{3,32}$'),
  description       text,
  percent_off       smallint check (percent_off between 1 and 100),
  amount_off_cents  integer check (amount_off_cents > 0),
  valid_from        timestamptz not null default now(),
  valid_until       timestamptz,
  max_redemptions   integer check (max_redemptions > 0),
  redemptions       integer not null default 0,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  check ((percent_off is null) <> (amount_off_cents is null))
);

-- ---------------------------------------------------------------------------
-- CRM
-- ---------------------------------------------------------------------------
create table public.leads (
  id                      uuid primary key default gen_random_uuid(),
  owner_id                uuid references public.profiles (id) on delete set null,
  full_name               text not null check (char_length(full_name) between 1 and 120),
  email                   text check (char_length(email) <= 320),
  phone                   text check (char_length(phone) <= 32),
  occupation              text check (char_length(occupation) <= 120),
  is_business_owner       boolean,
  referral_source         text check (char_length(referral_source) <= 120),
  primary_goals           text check (char_length(primary_goals) <= 2000),
  notes                   text check (char_length(notes) <= 8000),
  stage                   text not null default 'new_lead' check (stage in (
                            'new_lead','contacted','discovery_booked','discovery_completed','mentorship_offered',
                            'payment_pending','enrolled','follow_up_required','not_moving_forward','graduated','renewal_offered')),
  stage_position          integer not null default 0, -- ordering inside a Kanban column
  discovery_session_at    timestamptz,
  estimated_value_cents   integer check (estimated_value_cents >= 0),
  next_follow_up_on       date,
  converted_client_id     uuid references public.profiles (id) on delete set null,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create index leads_stage_idx on public.leads (stage, stage_position);
create index leads_follow_up_idx on public.leads (next_follow_up_on) where stage not in ('not_moving_forward','graduated');
create trigger leads_updated_at before update on public.leads
  for each row execute function app_private.set_updated_at();

create table public.lead_activities (
  id           uuid primary key default gen_random_uuid(),
  lead_id      uuid not null references public.leads (id) on delete cascade,
  actor_id     uuid references public.profiles (id) on delete set null,
  kind         text not null check (kind in ('note','email','call','sms','meeting','stage_change','payment')),
  summary      text not null check (char_length(summary) <= 4000),
  occurred_at  timestamptz not null default now(),
  created_at   timestamptz not null default now()
);
create index lead_activities_lead_idx on public.lead_activities (lead_id, occurred_at desc);

alter table public.appointments
  add constraint appointments_lead_fk foreign key (lead_id) references public.leads (id) on delete set null;

create table public.discovery_sessions (
  id                   uuid primary key default gen_random_uuid(),
  lead_id              uuid not null references public.leads (id) on delete cascade,
  appointment_id       uuid references public.appointments (id) on delete set null,
  mentor_id            uuid references public.profiles (id) on delete set null,
  status               text not null default 'awaiting_payment'
    check (status in ('awaiting_payment','scheduled','completed','cancelled','no_show')),
  intake               jsonb not null default '{}', -- questionnaire answers (personal, mindset, fitness, career)
  outcome              jsonb not null default '{}', -- goals, obstacles, commitments, suitability, plan
  enrollment_decision  text check (enrollment_decision in ('enroll','follow_up','not_a_fit','undecided')),
  follow_up_on         date,
  fee_creditable       boolean not null default true,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create trigger discovery_sessions_updated_at before update on public.discovery_sessions
  for each row execute function app_private.set_updated_at();

create table public.discovery_assessments (
  id                       uuid primary key default gen_random_uuid(),
  discovery_session_id     uuid not null unique references public.discovery_sessions (id) on delete cascade,
  mental_wellbeing         smallint check (mental_wellbeing between 1 and 10),
  physical_fitness         smallint check (physical_fitness between 1 and 10),
  nutrition_habits         smallint check (nutrition_habits between 1 and 10),
  personal_discipline      smallint check (personal_discipline between 1 and 10),
  professional_fulfillment smallint check (professional_fulfillment between 1 and 10),
  work_life_balance        smallint check (work_life_balance between 1 and 10),
  self_confidence          smallint check (self_confidence between 1 and 10),
  personal_direction       smallint check (personal_direction between 1 and 10),
  created_at               timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Payments & subscriptions
-- ---------------------------------------------------------------------------
create table public.payments (
  id                          uuid primary key default gen_random_uuid(),
  client_id                   uuid references public.profiles (id) on delete set null,
  lead_id                     uuid references public.leads (id) on delete set null,
  product_id                  uuid references public.products (id) on delete set null,
  payment_plan_id             uuid references public.payment_plans (id) on delete set null,
  enrollment_id               uuid references public.program_enrollments (id) on delete set null,
  amount_cents                integer not null check (amount_cents > 0),
  currency                    text not null default 'usd',
  status                      text not null check (status in ('scheduled','pending','succeeded','failed','refunded','partially_refunded','cancelled')),
  installment_number          smallint check (installment_number >= 1),
  due_date                    date,
  paid_at                     timestamptz,
  refunded_amount_cents       integer not null default 0 check (refunded_amount_cents >= 0),
  credit_applied_cents        integer not null default 0 check (credit_applied_cents >= 0),
  failure_reason              text check (char_length(failure_reason) <= 500),
  receipt_url                 text,
  stripe_payment_intent_id    text unique,
  stripe_checkout_session_id  text unique,
  stripe_invoice_id           text unique,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now(),
  check (refunded_amount_cents <= amount_cents),
  check (client_id is not null or lead_id is not null)
);
create index payments_client_idx on public.payments (client_id, due_date);
create index payments_status_idx on public.payments (status, due_date);
create unique index payments_installment_once on public.payments (enrollment_id, installment_number)
  where enrollment_id is not null and installment_number is not null;
create trigger payments_updated_at before update on public.payments
  for each row execute function app_private.set_updated_at();

create table public.subscriptions (
  id                      uuid primary key default gen_random_uuid(),
  client_id               uuid not null references public.profiles (id) on delete cascade,
  payment_plan_id         uuid references public.payment_plans (id) on delete set null,
  enrollment_id           uuid references public.program_enrollments (id) on delete set null,
  stripe_subscription_id  text unique,
  status                  text not null check (status in ('trialing','active','past_due','canceled','completed','incomplete')),
  installments_total      smallint check (installments_total >= 1), -- null = open-ended membership
  installments_paid       smallint not null default 0 check (installments_paid >= 0),
  current_period_end      timestamptz,
  cancel_at               timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  check (installments_total is null or installments_paid <= installments_total)
);
create trigger subscriptions_updated_at before update on public.subscriptions
  for each row execute function app_private.set_updated_at();

-- Webhook idempotency ledger. Payload is not stored (may contain personal data).
create table public.stripe_events (
  id            text primary key, -- Stripe event id (evt_…)
  type          text not null,
  livemode      boolean not null default false,
  received_at   timestamptz not null default now(),
  processed_at  timestamptz,
  status        text not null default 'received' check (status in ('received','processed','failed','ignored')),
  error         text
);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.products              enable row level security;
alter table public.payment_plans         enable row level security;
alter table public.promotions            enable row level security;
alter table public.leads                 enable row level security;
alter table public.lead_activities       enable row level security;
alter table public.discovery_sessions    enable row level security;
alter table public.discovery_assessments enable row level security;
alter table public.payments              enable row level security;
alter table public.subscriptions         enable row level security;
alter table public.stripe_events         enable row level security;

create policy products_read on public.products for select to authenticated using (is_active or app_private.is_admin());
create policy products_admin on public.products for all to authenticated
  using (app_private.is_admin()) with check (app_private.is_admin());
create policy payment_plans_read on public.payment_plans for select to authenticated using (
  app_private.is_admin() or (is_active and (not is_custom or custom_for_client_id = (select auth.uid())))
);
create policy payment_plans_admin on public.payment_plans for all to authenticated
  using (app_private.is_admin()) with check (app_private.is_admin());
create policy promotions_admin on public.promotions for all to authenticated
  using (app_private.is_admin()) with check (app_private.is_admin());

-- CRM: admin sees everything; mentors see leads they own.
create policy leads_access on public.leads for all to authenticated
  using (app_private.is_admin() or (app_private.is_staff() and owner_id = (select auth.uid())))
  with check (app_private.is_admin() or (app_private.is_staff() and owner_id = (select auth.uid())));

create or replace function app_private.can_access_lead(p_lead uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select app_private.is_admin() or exists (
    select 1 from public.leads l where l.id = p_lead and l.owner_id = (select auth.uid()) and app_private.is_staff()
  );
$$;
grant execute on function app_private.can_access_lead(uuid) to authenticated;

create policy lead_activities_access on public.lead_activities for all to authenticated
  using (app_private.can_access_lead(lead_id)) with check (app_private.can_access_lead(lead_id));
create policy discovery_sessions_access on public.discovery_sessions for all to authenticated
  using (app_private.can_access_lead(lead_id)) with check (app_private.can_access_lead(lead_id));
create policy discovery_assessments_access on public.discovery_assessments for all to authenticated
  using (exists (select 1 from public.discovery_sessions d where d.id = discovery_session_id and app_private.can_access_lead(d.lead_id)))
  with check (exists (select 1 from public.discovery_sessions d where d.id = discovery_session_id and app_private.can_access_lead(d.lead_id)));

-- Financial rows: the client sees their own; the administrator sees all; mentors see none.
create policy payments_select on public.payments for select to authenticated
  using (client_id = (select auth.uid()) or app_private.is_admin());
create policy subscriptions_select on public.subscriptions for select to authenticated
  using (client_id = (select auth.uid()) or app_private.is_admin());
-- No write policies: payments/subscriptions/stripe_events are written by the service role only.
