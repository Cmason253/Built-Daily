-- Migration 26: team management (mentors).
-- * One active primary mentor per client (partial unique index).
-- * assign_client_mentor(): administrator moves a client to another active mentor, atomically.
-- * set_staff_active(): administrator turns a mentor's access off or back on. Turning off ends all
--   of their active assignments and hands those clients to the administrator who did it.
-- Both run as the caller (security invoker) and check is_admin() themselves, so RLS still applies.

create unique index if not exists mca_one_active_primary
  on public.mentor_client_assignments (client_id) where ended_at is null and is_primary;

create or replace function public.assign_client_mentor(p_client uuid, p_mentor uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not app_private.is_admin() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if not exists (select 1 from public.client_profiles where client_id = p_client) then
    raise exception 'unknown client' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.user_roles r join public.profiles p on p.id = r.user_id
    where r.user_id = p_mentor and r.role in ('mentor', 'super_admin') and p.deactivated_at is null
  ) then
    raise exception 'not an active mentor' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.mentor_client_assignments where client_id = p_client and mentor_id = p_mentor and ended_at is null and is_primary) then
    return; -- already theirs
  end if;
  update public.mentor_client_assignments set ended_at = now(), updated_at = now()
    where client_id = p_client and ended_at is null and is_primary;
  insert into public.mentor_client_assignments (mentor_id, client_id) values (p_mentor, p_client);
end $$;

create or replace function public.set_staff_active(p_user uuid, p_active boolean)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_moved integer := 0;
  r record;
begin
  if not app_private.is_admin() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if p_user = v_me then
    raise exception 'you cannot turn off your own access' using errcode = '42501';
  end if;
  if exists (select 1 from public.user_roles where user_id = p_user and role = 'super_admin') then
    raise exception 'administrators cannot be turned off here' using errcode = '42501';
  end if;
  if not exists (select 1 from public.user_roles where user_id = p_user and role = 'mentor') then
    raise exception 'not a mentor' using errcode = 'P0002';
  end if;

  if p_active then
    update public.profiles set deactivated_at = null where id = p_user;
    return 0;
  end if;

  update public.profiles set deactivated_at = coalesce(deactivated_at, now()) where id = p_user;
  for r in
    select client_id from public.mentor_client_assignments
    where mentor_id = p_user and ended_at is null and is_primary
  loop
    update public.mentor_client_assignments set ended_at = now(), updated_at = now()
      where client_id = r.client_id and ended_at is null and is_primary;
    insert into public.mentor_client_assignments (mentor_id, client_id) values (v_me, r.client_id);
    v_moved := v_moved + 1;
  end loop;
  return v_moved;
end $$;

revoke all on function public.assign_client_mentor(uuid, uuid) from public, anon;
revoke all on function public.set_staff_active(uuid, boolean) from public, anon;
grant execute on function public.assign_client_mentor(uuid, uuid) to authenticated;
grant execute on function public.set_staff_active(uuid, boolean) to authenticated;
