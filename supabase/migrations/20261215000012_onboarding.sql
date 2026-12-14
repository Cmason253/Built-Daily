-- Client onboarding (Phase 2).
-- Clients walk through 10 steps themselves. They may record their own progress and answers, but:
--   * completion goes through complete_onboarding(), which checks every step and the four required
--     consent records, then creates a mentor task + notification;
--   * recurring sessions are booked through book_onboarding_sessions(), which enforces the mentor's
--     working days/hours, session length, buffer and the double-booking constraint;
--   * clients learn when their mentor is busy (time ranges only, no client details) through
--     my_mentor_busy_times(), and the mentor's booking window through my_mentor_booking_window().

alter table public.client_onboarding
  add column responses jsonb not null default '{}'
    check (jsonb_typeof(responses) = 'object' and octet_length(responses::text) <= 20000),
  add constraint client_onboarding_steps_object check (jsonb_typeof(steps) = 'object');

-- Clients update their own row (progress + answers).
create policy client_onboarding_client_update on public.client_onboarding for update to authenticated
  using (client_id = (select auth.uid())) with check (client_id = (select auth.uid()));

-- SECURITY INVOKER on purpose: current_user is 'authenticated' for direct client writes, and the
-- function owner when the change comes from complete_onboarding().
create or replace function app_private.guard_onboarding_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' or app_private.can_coach_client(old.client_id) then
    return new;
  end if;
  if old.completed_at is not null then
    raise exception 'Onboarding is already complete' using errcode = '42501';
  end if;
  if new.completed_at is distinct from old.completed_at
     or new.enrollment_id is distinct from old.enrollment_id
     or new.client_id <> old.client_id then
    raise exception 'Only your mentor can change this' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger client_onboarding_guard before update on public.client_onboarding
  for each row execute function app_private.guard_onboarding_update();

-- Booking window of the signed-in client's mentor.
create or replace function public.my_mentor_booking_window()
returns table (
  mentor_id uuid, timezone text, working_days smallint[], unavailable_days smallint[],
  workday_start time, workday_end time, session_duration_minutes smallint, buffer_minutes smallint
) language sql stable security definer set search_path = '' as $$
  select a.mentor_id,
         coalesce(s.timezone, 'America/Los_Angeles'),
         coalesce(s.working_days, '{1,2,3,4,5}'::smallint[]),
         coalesce(s.unavailable_days, '{6}'::smallint[]),
         coalesce(s.workday_start, '07:00'::time),
         coalesce(s.workday_end, '17:30'::time),
         coalesce(s.session_duration_minutes, 45::smallint),
         coalesce(s.buffer_minutes, 15::smallint)
  from public.mentor_client_assignments a
  left join public.mentor_settings s on s.mentor_id = a.mentor_id
  where a.client_id = (select auth.uid()) and a.ended_at is null
  order by a.is_primary desc, a.started_at
  limit 1;
$$;

-- Busy time ranges of the signed-in client's mentor. No client ids, names or kinds.
create or replace function public.my_mentor_busy_times(p_from timestamptz, p_to timestamptz)
returns table (starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select ap.starts_at, ap.ends_at
  from public.appointments ap
  where ap.status = 'scheduled'
    and ap.ends_at > p_from and ap.starts_at < p_to
    and p_to > p_from and p_to - p_from <= interval '120 days'
    and ap.mentor_id = (select w.mentor_id from public.my_mentor_booking_window() w)
  order by ap.starts_at;
$$;

create or replace function public.book_onboarding_sessions(p_starts timestamptz[])
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_client uuid := (select auth.uid());
  w record;
  v_n int := coalesce(array_length(p_starts, 1), 0);
  v_group uuid := gen_random_uuid();
  v_tz text;
  v_first timestamp;
  v_local timestamp;
  v_start timestamptz;
  v_end timestamptz;
  i int;
begin
  if v_client is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if not exists (select 1 from public.client_onboarding o where o.client_id = v_client and o.completed_at is null) then
    raise exception 'Session booking is only available during onboarding' using errcode = '42501';
  end if;
  select * into w from public.my_mentor_booking_window();
  if w.mentor_id is null then
    raise exception 'No mentor assigned yet' using errcode = 'P0001';
  end if;
  if v_n < 1 or v_n > 8 then
    raise exception 'Choose between 1 and 8 sessions' using errcode = '22023';
  end if;
  if exists (select 1 from public.appointments ap where ap.client_id = v_client and ap.kind = 'mentorship'
             and ap.status = 'scheduled' and ap.starts_at > now()) then
    raise exception 'Your sessions are already booked' using errcode = 'P0001';
  end if;
  select coalesce(p.timezone, 'America/Los_Angeles') into v_tz from public.profiles p where p.id = v_client;
  v_first := p_starts[1] at time zone w.timezone;

  for i in 1 .. v_n loop
    v_start := p_starts[i];
    v_end := v_start + make_interval(mins => w.session_duration_minutes);
    v_local := v_start at time zone w.timezone;
    if v_local <> v_first + make_interval(days => 7 * (i - 1)) then
      raise exception 'Sessions must be weekly at the same time' using errcode = '22023';
    end if;
    if v_start < now() + interval '1 hour' or v_start > now() + interval '70 days' then
      raise exception 'That time is outside the booking window' using errcode = '22023';
    end if;
    if extract(minute from v_local)::int % 15 <> 0 or extract(second from v_local) <> 0 then
      raise exception 'Choose a listed time' using errcode = '22023';
    end if;
    if not (extract(dow from v_local)::smallint = any (w.working_days))
       or extract(dow from v_local)::smallint = any (w.unavailable_days)
       or v_local::time < w.workday_start
       or (v_end at time zone w.timezone)::time > w.workday_end
       or (v_end at time zone w.timezone)::date <> v_local::date then
      raise exception 'Your mentor is not available then' using errcode = '22023';
    end if;
    if exists (select 1 from public.appointments ap
               where ap.mentor_id = w.mentor_id and ap.status = 'scheduled'
                 and tstzrange(ap.starts_at - make_interval(mins => w.buffer_minutes),
                               ap.ends_at + make_interval(mins => w.buffer_minutes), '[)')
                     && tstzrange(v_start, v_end, '[)')) then
      raise exception 'That time was just taken. Pick another.' using errcode = '23P01';
    end if;
    insert into public.appointments (mentor_id, client_id, kind, starts_at, ends_at, booked_timezone,
                                     recurrence_group_id, created_by)
    values (w.mentor_id, v_client, 'mentorship', v_start, v_end, v_tz, v_group, v_client);
  end loop;
  return v_n;
end $$;

create or replace function public.complete_onboarding()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_client uuid := (select auth.uid());
  o public.client_onboarding%rowtype;
  w record;
  v_name text;
  k text;
begin
  select * into o from public.client_onboarding where client_id = v_client for update;
  if not found then
    raise exception 'No onboarding in progress' using errcode = '42501';
  end if;
  if o.completed_at is not null then
    return;
  end if;
  foreach k in array array['account','agreement','privacy','scope','personal','fitness','goals','training','sessions'] loop
    if not (o.steps ? k) then
      raise exception 'Finish every step first' using errcode = 'P0001';
    end if;
  end loop;
  if (select count(distinct c.consent_type) from public.consent_records c
      where c.user_id = v_client and c.granted and c.revoked_at is null
        and c.consent_type in ('coaching_agreement','privacy_policy','coaching_scope','communication_boundaries')) < 4 then
    raise exception 'The required agreements have not been accepted' using errcode = 'P0001';
  end if;

  update public.client_onboarding
     set steps = steps || jsonb_build_object('program', now()), completed_at = now()
   where client_id = v_client;

  select * into w from public.my_mentor_booking_window();
  select coalesce(p.preferred_name, p.full_name) into v_name from public.profiles p where p.id = v_client;
  if w.mentor_id is not null then
    insert into public.mentor_tasks (mentor_id, client_id, title, notes, priority, show_in_priorities, due_date)
    values (w.mentor_id, v_client, format('Review %s''s onboarding', v_name),
            'Onboarding complete. Review the intake answers and confirm the first session.',
            'medium', true, (now() at time zone w.timezone)::date);
    insert into public.notifications (user_id, kind, title, link)
    values (w.mentor_id, 'onboarding_complete', format('%s finished onboarding', v_name), '/mentor/clients/' || v_client);
  end if;
end $$;

revoke all on function public.my_mentor_booking_window() from public, anon;
revoke all on function public.my_mentor_busy_times(timestamptz, timestamptz) from public, anon;
revoke all on function public.book_onboarding_sessions(timestamptz[]) from public, anon;
revoke all on function public.complete_onboarding() from public, anon;
grant execute on function public.my_mentor_booking_window() to authenticated;
grant execute on function public.my_mentor_busy_times(timestamptz, timestamptz) to authenticated;
grant execute on function public.book_onboarding_sessions(timestamptz[]) to authenticated;
grant execute on function public.complete_onboarding() to authenticated;
