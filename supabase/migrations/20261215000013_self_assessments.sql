-- Personal development self-assessments (non-clinical coaching self-assessment), Phase 2.
-- * Scheduled automatically when onboarding completes: baseline (program start), week 4 (day 25), week 8 (day 55).
-- * Clients can't create, reschedule or rewrite assessments; they submit an open one exactly once,
--   with all eight 1–10 ratings, and the server stamps the time.
-- * Coaches can complete one with the client (e.g. on a call) and adjust due dates.

alter table public.client_assessments
  add constraint client_assessments_complete_has_scores check (
    completed_at is null or (
      mental_wellbeing is not null and physical_fitness is not null and nutrition_habits is not null
      and personal_discipline is not null and professional_fulfillment is not null and work_life_balance is not null
      and self_confidence is not null and personal_direction is not null
    )
  );

-- SECURITY INVOKER: current_user is 'authenticated' for direct API writes and the function owner
-- for writes made by SECURITY DEFINER functions/triggers.
create or replace function app_private.guard_client_assessment()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_today date;
begin
  if current_user <> 'authenticated' or app_private.can_coach_client(coalesce(new.client_id, old.client_id)) then
    return new;
  end if;
  if tg_op = 'INSERT' then
    raise exception 'Assessments are scheduled by your mentor' using errcode = '42501';
  end if;
  if old.completed_at is not null then
    raise exception 'This self-assessment has already been submitted' using errcode = '42501';
  end if;
  if new.client_id <> old.client_id or new.kind <> old.kind or new.due_date <> old.due_date
     or new.enrollment_id is distinct from old.enrollment_id then
    raise exception 'Only your mentor can change the schedule' using errcode = '42501';
  end if;
  if new.completed_at is null then
    raise exception 'Submit all eight ratings at once' using errcode = '22023';
  end if;
  select (now() at time zone coalesce(p.timezone, 'UTC'))::date into v_today from public.profiles p where p.id = old.client_id;
  if old.kind <> 'onboarding' and v_today < old.due_date - 3 then
    raise exception 'This self-assessment opens 3 days before it is due' using errcode = '22023';
  end if;
  new.completed_at := now(); -- no back- or forward-dating
  return new;
end $$;
create trigger client_assessments_guard before insert or update on public.client_assessments
  for each row execute function app_private.guard_client_assessment();

-- Schedule the three self-assessments when onboarding completes.
create or replace function app_private.schedule_assessments_on_onboarding()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  e record;
begin
  if old.completed_at is not null or new.completed_at is null then
    return new;
  end if;
  select id, start_date into e from public.program_enrollments
   where client_id = new.client_id and status in ('active','paused')
   order by start_date desc limit 1;
  if e.id is null then
    return new;
  end if;
  insert into public.client_assessments (client_id, enrollment_id, kind, due_date)
  values (new.client_id, e.id, 'onboarding', e.start_date),
         (new.client_id, e.id, 'week_4', e.start_date + 24),
         (new.client_id, e.id, 'week_8', e.start_date + 54)
  on conflict do nothing;
  return new;
end $$;
create trigger client_onboarding_schedule_assessments after update of completed_at on public.client_onboarding
  for each row execute function app_private.schedule_assessments_on_onboarding();
