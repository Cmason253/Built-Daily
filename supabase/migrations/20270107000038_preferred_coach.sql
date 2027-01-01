-- BUILT DAILY — 0038 Preferred coach on the "Talk to a coach" form
-- The public Meet the coaches page lists coaches by a short slug (ike, corey). A visitor applying for a
-- call can pick one; that coach then owns the CRM lead and gets the call task. With no choice, the lead
-- goes to the longest-standing administrator as before.
--
-- public_coaches maps a public slug to a staff account. Visitors never read it directly: RLS is on with
-- staff-only read access, and the security-definer application function is the only other reader.

create table if not exists public.public_coaches (
  slug         text primary key check (slug ~ '^[a-z0-9-]{2,40}$'),
  mentor_id    uuid not null unique references public.profiles (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 120),
  created_at   timestamptz not null default now()
);
alter table public.public_coaches enable row level security;
drop policy if exists public_coaches_staff_read on public.public_coaches;
create policy public_coaches_staff_read on public.public_coaches for select to authenticated
  using (exists (select 1 from public.user_roles r where r.user_id = auth.uid() and r.role in ('mentor', 'super_admin')));
revoke all on public.public_coaches from anon;

-- The two coaches on the site today, matched by name; a no-op anywhere they don't exist.
insert into public.public_coaches (slug, mentor_id, display_name)
select v.slug, p.id, v.name
from (values ('ike', 'Ike Ohanson'), ('corey', 'Corey Mason')) as v(slug, name)
join public.profiles p on p.full_name = v.name
where exists (select 1 from public.user_roles r where r.user_id = p.id and r.role in ('mentor', 'super_admin'))
on conflict do nothing;

create or replace function public.submit_mentorship_application(
  p_name text, p_email text, p_phone text, p_occupation text, p_is_business_owner boolean,
  p_goal text, p_obstacle text, p_heard_from text, p_best_time text, p_preferred_coach text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_name     text := btrim(coalesce(p_name, ''));
  v_email    text := lower(btrim(coalesce(p_email, '')));
  v_phone    text := btrim(coalesce(p_phone, ''));
  v_occ      text := nullif(btrim(coalesce(p_occupation, '')), '');
  v_goal     text := btrim(coalesce(p_goal, ''));
  v_obstacle text := nullif(btrim(coalesce(p_obstacle, '')), '');
  v_heard    text := nullif(btrim(coalesce(p_heard_from, '')), '');
  v_time     text := btrim(coalesce(p_best_time, ''));
  v_coach    text := nullif(lower(btrim(coalesce(p_preferred_coach, ''))), '');
  v_coach_id uuid;
  v_coach_nm text;
  v_source   constant text := 'Website application';
  v_owner    uuid;
  v_tz       text;
  v_value    integer;
  v_today    date;
  v_lead     uuid;
begin
  if char_length(v_name) not between 1 and 120 then raise exception 'Please enter your name.' using errcode = 'P0001'; end if;
  if char_length(v_email) > 320 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid email address.' using errcode = 'P0001';
  end if;
  if char_length(v_phone) not between 7 and 32 or v_phone !~ '^[0-9+(). -]+$' then
    raise exception 'Please enter a phone number so a coach can call you.' using errcode = 'P0001';
  end if;
  if char_length(coalesce(v_occ, '')) > 120 then raise exception 'Please shorten your occupation.' using errcode = 'P0001'; end if;
  if char_length(v_goal) not between 5 and 1000 then
    raise exception 'Please share your main goal (5 to 1,000 characters).' using errcode = 'P0001';
  end if;
  if char_length(coalesce(v_obstacle, '')) > 1000 then raise exception 'Please keep it under 1,000 characters.' using errcode = 'P0001'; end if;
  if char_length(coalesce(v_heard, '')) > 120 then raise exception 'Please shorten how you heard about us.' using errcode = 'P0001'; end if;
  if v_time not in ('morning', 'midday', 'afternoon', 'evening', 'any') then
    raise exception 'Please choose the best time to call.' using errcode = 'P0001';
  end if;
  -- Preferred coach: a slug from the public coaches list, or none. An unknown or inactive coach is
  -- refused rather than silently ignored, so the visitor knows their choice didn't stick.
  if v_coach is not null then
    select pc.mentor_id, pc.display_name into v_coach_id, v_coach_nm
      from public.public_coaches pc
      join public.profiles p on p.id = pc.mentor_id and p.deactivated_at is null
     where pc.slug = v_coach
       and exists (select 1 from public.user_roles r where r.user_id = pc.mentor_id and r.role in ('mentor', 'super_admin'));
    if v_coach_id is null then raise exception 'Please choose a coach from the list.' using errcode = 'P0001'; end if;
  end if;

  -- Throttle: one application per address per 24 hours, and a ceiling for the whole site.
  if exists (select 1 from public.leads where lower(email) = v_email and referral_source = v_source
             and created_at > now() - interval '24 hours') then
    raise exception 'We already have your application. A coach will be in touch soon.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.leads where referral_source = v_source and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'We''re receiving a lot of applications right now. Please try again in an hour.' using errcode = 'P0001';
  end if;

  -- Owner: the longest-standing administrator, else the longest-standing mentor.
  select ur.user_id into v_owner from public.user_roles ur where ur.role = 'super_admin' order by ur.created_at limit 1;
  if v_owner is null then
    select ur.user_id into v_owner from public.user_roles ur where ur.role = 'mentor' order by ur.created_at limit 1;
  end if;
  -- A chosen coach owns the lead and gets the call task.
  v_owner := coalesce(v_coach_id, v_owner);
  select coalesce((select timezone from public.profiles where id = v_owner), 'America/Los_Angeles') into v_tz;
  v_today := (now() at time zone v_tz)::date;

  -- Value: today's paid-in-full price for the mentorship.
  select min(pp.total_amount_cents) into v_value
    from public.payment_plans pp join public.products p on p.id = pp.product_id
   where p.kind = 'mentorship' and p.is_active and pp.is_active and not pp.is_custom and pp.kind = 'one_time';

  insert into public.leads (owner_id, full_name, email, phone, occupation, is_business_owner, referral_source,
                            primary_goals, notes, stage, estimated_value_cents, next_follow_up_on)
  values (v_owner, v_name, v_email, v_phone, v_occ, p_is_business_owner, v_source, v_goal,
          concat_ws(E'\n', 'Applied on the website.',
                    'Best time to call: ' || v_time,
                    'Preferred coach: ' || v_coach_nm,
                    'Biggest obstacle: ' || v_obstacle,
                    'Heard about BUILT DAILY from: ' || v_heard),
          'new_lead', v_value, v_today)
  returning id into v_lead;
  insert into public.lead_activities (lead_id, kind, summary)
  values (v_lead, 'note', 'Applied for mentorship on the website');

  if v_owner is not null then
    insert into public.mentor_tasks (mentor_id, title, notes, priority, show_in_priorities, due_date)
    values (v_owner, left(format('Call %s (mentorship application)', v_name), 200),
            left(concat_ws(E'\n', v_phone || ' · ' || v_email || ' · best time: ' || v_time, 'Preferred coach: ' || v_coach_nm, '', 'Goal: ' || v_goal,
                           'Obstacle: ' || v_obstacle), 2000),
            'high', true, v_today);
  end if;
  -- Audit the operation only; the answers stay in the CRM.
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (null, 'application.submitted', 'lead', v_lead::text,
          case when v_coach is null then '{}'::jsonb else jsonb_build_object('preferred_coach', v_coach) end);
end $$;

revoke all on function public.submit_mentorship_application(text, text, text, text, boolean, text, text, text, text, text) from public;
grant execute on function public.submit_mentorship_application(text, text, text, text, boolean, text, text, text, text, text) to anon, authenticated, service_role;

-- The nine-argument version stays callable (no preferred coach) so a page still open on the previous
-- release keeps working.
create or replace function public.submit_mentorship_application(
  p_name text, p_email text, p_phone text, p_occupation text, p_is_business_owner boolean,
  p_goal text, p_obstacle text, p_heard_from text, p_best_time text
) returns void
language sql security definer set search_path = '' as $$
  select public.submit_mentorship_application(p_name, p_email, p_phone, p_occupation, p_is_business_owner,
                                              p_goal, p_obstacle, p_heard_from, p_best_time, null::text);
$$;
revoke all on function public.submit_mentorship_application(text, text, text, text, boolean, text, text, text, text) from public;
grant execute on function public.submit_mentorship_application(text, text, text, text, boolean, text, text, text, text) to anon, authenticated, service_role;
