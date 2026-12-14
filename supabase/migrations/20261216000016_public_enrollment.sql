-- Public enrollment (Phase 3).
-- An applicant fills in the enrollment form on the website (no account yet), pays through Stripe
-- Checkout, and the VERIFIED Stripe webhook provisions their client account.
--
-- * enrollment_applications holds the pre-payment answers. Applicants have no account, so the table
--   has NO client/anon policies: the server writes it with the service-role key, and only the
--   super administrator can read it in the app (it can contain self-reported health information).
-- * All provisioning runs inside one SECURITY DEFINER function so a paid applicant either gets a
--   complete client setup or nothing (the webhook is retried by Stripe on failure). The functions
--   are executable by service_role only.
-- * Fixed installment plans: payment rows are scheduled up front; each paid Stripe invoice fills the
--   next one; the server cancels the Stripe subscription once the agreed number has been paid.

create table public.enrollment_applications (
  id                          uuid primary key default gen_random_uuid(),
  lead_id                     uuid references public.leads (id) on delete set null,
  payment_plan_id             uuid not null references public.payment_plans (id) on delete restrict,
  full_name                   text not null check (char_length(full_name) between 1 and 120),
  email                       text not null check (char_length(email) between 3 and 320 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  phone                       text check (char_length(phone) <= 32),
  timezone                    text not null default 'America/Los_Angeles' check (char_length(timezone) <= 64),
  answers                     jsonb not null default '{}' check (jsonb_typeof(answers) = 'object' and octet_length(answers::text) <= 20000),
  terms_accepted_at           timestamptz not null,
  status                      text not null default 'submitted'
                                check (status in ('submitted','checkout_started','provisioned','failed','cancelled')),
  stripe_checkout_session_id  text unique,
  stripe_customer_id          text,
  stripe_subscription_id      text unique,
  client_id                   uuid references public.profiles (id) on delete set null,
  enrollment_id               uuid references public.program_enrollments (id) on delete set null,
  failure_reason              text check (char_length(failure_reason) <= 500),
  provisioned_at              timestamptz,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now()
);
create index enrollment_applications_email_idx on public.enrollment_applications (lower(email));
create index enrollment_applications_status_idx on public.enrollment_applications (status, created_at desc);
create trigger enrollment_applications_updated_at before update on public.enrollment_applications
  for each row execute function app_private.set_updated_at();
alter table public.enrollment_applications enable row level security;
create policy enrollment_applications_admin_read on public.enrollment_applications for select to authenticated
  using (app_private.is_admin());

create index if not exists payments_subscription_lookup on public.payments (enrollment_id, installment_number);
create index if not exists subscriptions_enrollment_idx on public.subscriptions (enrollment_id);

-- Which mentor new enrollments go to. Null → the longest-standing mentor.
insert into public.application_settings (key, value, description) values
  ('enrollment.default_mentor_id', 'null', 'Mentor assigned to clients who enroll through the website (null = first mentor)'),
  ('enrollment.start_lead_days', '3', 'Program starts on the first Monday at least this many days after payment')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- First Monday at least p_lead_days after p_paid_on.
create or replace function app_private.enrollment_start_date(p_paid_on date, p_lead_days int)
returns date language sql immutable set search_path = '' as $$
  select d from (select (p_paid_on + greatest(p_lead_days, 0)) as base) b,
    lateral (select b.base + ((8 - extract(isodow from b.base)::int) % 7) as d) x;
$$;

-- ---------------------------------------------------------------------------
-- Provision a paid application. Idempotent: a second call returns the same enrollment.
create or replace function public.provision_enrollment(
  p_application_id   uuid,
  p_user_id          uuid,
  p_paid_at          timestamptz,
  p_amount_cents     integer,
  p_payment_intent   text,
  p_checkout_session text,
  p_subscription     text,
  p_invoice          text,
  p_receipt_url      text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  a          public.enrollment_applications%rowtype;
  plan       public.payment_plans%rowtype;
  v_program  public.coaching_programs%rowtype;
  v_weeks    smallint;
  v_mentor   uuid;
  v_start    date;
  v_enroll   uuid;
  v_paid_on  date;
  v_lead     int;
  v_name     text;
  i          int;
begin
  select * into a from public.enrollment_applications where id = p_application_id for update;
  if not found then raise exception 'Unknown application' using errcode = 'P0002'; end if;
  if a.status = 'provisioned' then return a.enrollment_id; end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'Account profile missing' using errcode = 'P0002';
  end if;

  select * into plan from public.payment_plans where id = a.payment_plan_id;
  select cp.* into v_program from public.coaching_programs cp
    join public.products pr on pr.program_id = cp.id where pr.id = plan.product_id;
  if v_program.id is null then raise exception 'Plan is not linked to a program' using errcode = 'P0001'; end if;
  select coalesce(t.duration_weeks, 8) into v_weeks from public.program_templates t where t.id = v_program.template_id;
  v_weeks := coalesce(v_weeks, 8);

  if exists (select 1 from public.program_enrollments where client_id = p_user_id and status in ('pending','active')) then
    raise exception 'This person already has an active enrollment' using errcode = 'P0001';
  end if;

  -- Mentor: configured default, else the longest-standing mentor.
  select nullif(value #>> '{}', '')::uuid into v_mentor from public.application_settings where key = 'enrollment.default_mentor_id';
  if v_mentor is null or not exists (select 1 from public.user_roles where user_id = v_mentor and role = 'mentor') then
    select ur.user_id into v_mentor from public.user_roles ur where ur.role = 'mentor' order by ur.created_at limit 1;
  end if;
  if v_mentor is null then raise exception 'No mentor is available for new enrollments' using errcode = 'P0001'; end if;

  -- Account basics.
  insert into public.user_roles (user_id, role) values (p_user_id, 'client') on conflict do nothing;
  update public.profiles set
      full_name = a.full_name,
      phone     = coalesce(a.phone, phone),
      timezone  = a.timezone
    where id = p_user_id;
  insert into public.client_profiles (client_id, occupation, is_business_owner)
  values (p_user_id,
          left(nullif(a.answers #>> '{personal,occupation}', ''), 120),
          (a.answers #>> '{personal,isBusinessOwner}')::boolean)
  on conflict (client_id) do update set
    occupation = coalesce(excluded.occupation, public.client_profiles.occupation),
    is_business_owner = coalesce(excluded.is_business_owner, public.client_profiles.is_business_owner);
  if not exists (select 1 from public.mentor_client_assignments where client_id = p_user_id and ended_at is null and is_primary) then
    insert into public.mentor_client_assignments (mentor_id, client_id) values (v_mentor, p_user_id);
  end if;

  -- Enrollment + the client's own copy of the program weeks.
  v_paid_on := (p_paid_at at time zone a.timezone)::date;
  select coalesce((value #>> '{}')::int, 3) into v_lead from public.application_settings where key = 'enrollment.start_lead_days';
  v_start := app_private.enrollment_start_date(v_paid_on, coalesce(v_lead, 3));
  insert into public.program_enrollments (client_id, program_id, template_id, mentor_id, start_date, end_date, status)
  values (p_user_id, v_program.id, v_program.template_id, v_mentor, v_start, v_start + v_weeks * 7, 'active')
  returning id into v_enroll;
  insert into public.enrollment_weeks (enrollment_id, client_id, week_number, title, focus_areas, content)
  select v_enroll, p_user_id, w.week_number, w.title, w.focus_areas, w.content
    from public.program_weeks w where w.template_id = v_program.template_id;

  -- Onboarding starts with the account step done and the application answers pre-filled.
  insert into public.client_onboarding (client_id, enrollment_id, steps, responses)
  values (p_user_id, v_enroll, jsonb_build_object('account', now()),
          jsonb_strip_nulls(jsonb_build_object('personal', a.answers -> 'personal', 'fitness', a.answers -> 'fitness')))
  on conflict (client_id) do update set enrollment_id = excluded.enrollment_id, steps = excluded.steps,
    responses = excluded.responses, completed_at = null;

  -- Payments: the first one is paid now; installment plans schedule the rest.
  if plan.kind = 'installments' then
    insert into public.payments (client_id, lead_id, product_id, payment_plan_id, enrollment_id, amount_cents, currency, status,
                                 installment_number, due_date, paid_at, stripe_payment_intent_id, stripe_checkout_session_id, stripe_invoice_id, receipt_url)
    values (p_user_id, a.lead_id, plan.product_id, plan.id, v_enroll, coalesce(p_amount_cents, plan.installment_amount_cents), plan.currency, 'succeeded',
            1, v_paid_on, p_paid_at, p_payment_intent, p_checkout_session, p_invoice, p_receipt_url);
    for i in 2..plan.installment_count loop
      insert into public.payments (client_id, lead_id, product_id, payment_plan_id, enrollment_id, amount_cents, currency, status, installment_number, due_date)
      values (p_user_id, a.lead_id, plan.product_id, plan.id, v_enroll, plan.installment_amount_cents, plan.currency, 'scheduled', i,
              case plan.billing_interval when 'week' then v_paid_on + (i - 1) * 7 else (v_paid_on + make_interval(months => i - 1))::date end);
    end loop;
    insert into public.subscriptions (client_id, payment_plan_id, enrollment_id, stripe_subscription_id, status, installments_total, installments_paid)
    values (p_user_id, plan.id, v_enroll, p_subscription, 'active', plan.installment_count, 1);
  else
    insert into public.payments (client_id, lead_id, product_id, payment_plan_id, enrollment_id, amount_cents, currency, status,
                                 installment_number, due_date, paid_at, stripe_payment_intent_id, stripe_checkout_session_id, receipt_url)
    values (p_user_id, a.lead_id, plan.product_id, plan.id, v_enroll, coalesce(p_amount_cents, plan.total_amount_cents), plan.currency, 'succeeded',
            1, v_paid_on, p_paid_at, p_payment_intent, p_checkout_session, p_receipt_url);
  end if;

  -- CRM.
  if a.lead_id is not null then
    update public.leads set stage = 'enrolled', converted_client_id = p_user_id, owner_id = coalesce(owner_id, v_mentor) where id = a.lead_id;
    insert into public.lead_activities (lead_id, kind, summary)
    values (a.lead_id, 'payment', format('Enrolled online: %s', plan.name));
  end if;

  update public.enrollment_applications
     set status = 'provisioned', client_id = p_user_id, enrollment_id = v_enroll, provisioned_at = now(),
         stripe_checkout_session_id = coalesce(stripe_checkout_session_id, p_checkout_session),
         stripe_subscription_id = coalesce(stripe_subscription_id, p_subscription), failure_reason = null
   where id = a.id;

  -- Tell the mentor.
  v_name := a.full_name;
  insert into public.mentor_tasks (mentor_id, client_id, title, notes, priority, show_in_priorities, due_date)
  values (v_mentor, p_user_id, format('Welcome %s: new enrollment', v_name),
          format('%s enrolled online (%s). Program starts %s. They are completing onboarding now.', v_name, plan.name, to_char(v_start, 'Mon DD')),
          'high', true, (now() at time zone a.timezone)::date);
  insert into public.notifications (user_id, kind, title, link)
  values (v_mentor, 'new_enrollment', format('%s enrolled (%s)', v_name, plan.name), '/mentor/clients/' || p_user_id);
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, client_id, metadata)
  values (null, 'enrollment.provisioned', 'enrollment', v_enroll::text, p_user_id,
          jsonb_build_object('plan', plan.name, 'application_id', a.id));
  return v_enroll;
end $$;

-- ---------------------------------------------------------------------------
-- A paid installment invoice fills the next scheduled payment. Returns paid/total so the caller can
-- cancel the Stripe subscription once the agreed number has been paid. Idempotent per invoice.
create or replace function public.record_installment_payment(
  p_subscription text, p_invoice text, p_amount_cents integer, p_paid_at timestamptz, p_payment_intent text, p_receipt_url text default null
) returns table (paid integer, total integer, client_id uuid) language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions%rowtype;
  v_payment uuid;
begin
  select * into s from public.subscriptions where stripe_subscription_id = p_subscription for update;
  if not found then return; end if; -- not ours yet (checkout webhook will record the first invoice)
  -- Stripe retries a failed invoice under the same id, so match by invoice first.
  select p.id into v_payment from public.payments p where p.stripe_invoice_id = p_invoice;
  if v_payment is null then
    select p.id into v_payment from public.payments p
     where p.enrollment_id = s.enrollment_id and p.status in ('scheduled','pending','failed')
     order by p.installment_number limit 1;
  end if;
  if v_payment is not null then
    update public.payments set status = 'succeeded', paid_at = p_paid_at, amount_cents = coalesce(p_amount_cents, amount_cents),
           stripe_invoice_id = p_invoice, stripe_payment_intent_id = coalesce(p_payment_intent, stripe_payment_intent_id),
           receipt_url = coalesce(p_receipt_url, receipt_url), failure_reason = null
     where id = v_payment and status <> 'succeeded';
  end if;
  update public.subscriptions su set
      installments_paid = least(su.installments_total, (select count(*) from public.payments p where p.enrollment_id = s.enrollment_id and p.status = 'succeeded')),
      status = case when su.status = 'past_due' then 'active' else su.status end
   where su.id = s.id
   returning su.installments_paid, su.installments_total, su.client_id into paid, total, client_id;
  return next;
end $$;

create or replace function public.complete_installment_subscription(p_subscription text)
returns void language sql security definer set search_path = '' as $$
  update public.subscriptions set status = 'completed', cancel_at = now() where stripe_subscription_id = p_subscription;
$$;

-- A failed installment: mark the next due payment failed and raise a priority for the mentor.
create or replace function public.record_installment_failure(p_subscription text, p_invoice text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions%rowtype;
  v_payment uuid;
  v_mentor uuid;
  v_name text;
begin
  select * into s from public.subscriptions where stripe_subscription_id = p_subscription for update;
  if not found then return; end if;
  -- Retries of the same invoice update the same payment.
  select p.id into v_payment from public.payments p where p.stripe_invoice_id = p_invoice;
  if v_payment is null then
    select p.id into v_payment from public.payments p where p.enrollment_id = s.enrollment_id and p.status in ('scheduled','pending')
     order by p.installment_number limit 1;
  end if;
  update public.payments set status = 'failed', failure_reason = left(coalesce(p_reason, 'Card declined'), 500), stripe_invoice_id = p_invoice
   where id = v_payment and status <> 'succeeded';
  update public.subscriptions set status = 'past_due' where id = s.id;
  select e.mentor_id, pr.full_name into v_mentor, v_name from public.program_enrollments e join public.profiles pr on pr.id = e.client_id where e.id = s.enrollment_id;
  if v_mentor is not null and not exists (
      select 1 from public.mentor_tasks t where t.client_id = s.client_id and t.completed_at is null and t.title like 'Payment failed:%') then
    insert into public.mentor_tasks (mentor_id, client_id, title, notes, priority, show_in_priorities, due_date)
    values (v_mentor, s.client_id, format('Payment failed: %s', v_name), 'An installment payment failed. Stripe will retry automatically.', 'high', true, current_date);
  end if;
end $$;

-- Refunds (full or partial), matched by payment intent.
create or replace function public.record_refund(p_payment_intent text, p_refunded_cents integer)
returns void language sql security definer set search_path = '' as $$
  update public.payments set
      refunded_amount_cents = least(amount_cents, greatest(0, p_refunded_cents)),
      status = case when p_refunded_cents >= amount_cents then 'refunded' else 'partially_refunded' end
   where stripe_payment_intent_id = p_payment_intent and p_refunded_cents > 0;
$$;

-- Webhook idempotency: true only the first time an event id is seen (or when a previous attempt failed).
create or replace function public.claim_stripe_event(p_id text, p_type text, p_livemode boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  insert into public.stripe_events (id, type, livemode) values (p_id, p_type, p_livemode) on conflict (id) do nothing;
  if found then return true; end if;
  update public.stripe_events set status = 'received', error = null where id = p_id and status = 'failed';
  return found;
end $$;

create or replace function public.finish_stripe_event(p_id text, p_status text, p_error text default null)
returns void language sql security definer set search_path = '' as $$
  update public.stripe_events set status = p_status, error = left(p_error, 500), processed_at = now() where id = p_id;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.provision_enrollment(uuid, uuid, timestamptz, integer, text, text, text, text, text)',
    'public.record_installment_payment(text, text, integer, timestamptz, text, text)',
    'public.complete_installment_subscription(text)',
    'public.record_installment_failure(text, text, text)',
    'public.record_refund(text, integer)',
    'public.claim_stripe_event(text, text, boolean)',
    'public.finish_stripe_event(text, text, text)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
revoke all on function app_private.enrollment_start_date(date, int) from public;
