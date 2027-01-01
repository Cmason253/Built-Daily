-- BUILT DAILY — 0039 Preferred coach on the Enroll form
-- The enrollment application can carry answers.preferredCoach (a public_coaches slug from migration 38).
-- When the payment clears, provision_enrollment assigns that coach as the client's mentor, owner of the
-- enrollment, and recipient of the welcome task and notification. An unknown or deactivated coach falls
-- back to the old rule (configured default, else the longest-standing mentor), so a payment never fails
-- because of the choice. Same signature and grants as 0016.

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

  -- Mentor: the coach the client picked on the form (if still an active coach), else the configured
  -- default, else the longest-standing mentor.
  select pc.mentor_id into v_mentor
    from public.public_coaches pc join public.profiles p on p.id = pc.mentor_id and p.deactivated_at is null
   where pc.slug = lower(nullif(a.answers ->> 'preferredCoach', ''))
     and exists (select 1 from public.user_roles r where r.user_id = pc.mentor_id and r.role = 'mentor');
  if v_mentor is null then
    select nullif(value #>> '{}', '')::uuid into v_mentor from public.application_settings where key = 'enrollment.default_mentor_id';
  end if;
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
