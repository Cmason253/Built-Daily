-- BUILT DAILY — 0017 Community group chat ("BUILT DAILY Crew")
--
-- One shared room for clients and staff. Privacy model:
--   * Joining is opt-in: a client picks a display name and accepts the community guidelines.
--     Other members see that display name only, never the client's profile, goals or check-ins.
--   * Reading requires being a current (not removed) member and the `community` flag being on.
--   * Posting additionally requires not being muted. Authors can't be spoofed; timestamps are server-set.
--   * Authors delete their own messages; staff can delete any message and mute/remove members.
--   * Photos live in the private `community-photos` bucket under <author_id>/<uuid>.jpg and are served
--     via short-lived signed URLs after a membership check. The app strips EXIF (incl. GPS) before upload.

-- ---------------------------------------------------------------------------------------------
-- Tables

create table public.community_members (
  user_id            uuid primary key references public.profiles (id) on delete cascade,
  display_name       text not null check (char_length(btrim(display_name)) between 2 and 40),
  guidelines_version text not null check (char_length(guidelines_version) between 1 and 32),
  joined_at          timestamptz not null default now(),
  last_read_at       timestamptz not null default now(),
  muted_until        timestamptz,
  removed_at         timestamptz,
  removed_by         uuid references public.profiles (id) on delete set null,
  updated_at         timestamptz not null default now()
);
create trigger community_members_updated_at before update on public.community_members
  for each row execute function app_private.set_updated_at();

create table public.community_messages (
  id           uuid primary key default gen_random_uuid(),
  author_id    uuid not null references public.profiles (id) on delete cascade,
  body         text check (char_length(body) <= 2000),
  photo_path   text unique check (photo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'),
  photo_width  int check (photo_width between 1 and 4096),
  photo_height int check (photo_height between 1 and 4096),
  created_at   timestamptz not null default now(),
  check (nullif(btrim(coalesce(body, '')), '') is not null or photo_path is not null),
  check (photo_path is null or split_part(photo_path, '/', 1) = author_id::text)
);
create index community_messages_created_idx on public.community_messages (created_at desc);
create index community_messages_author_idx on public.community_messages (author_id);

create table public.community_reactions (
  message_id uuid not null references public.community_messages (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('heart','thumbs_up','haha','emphasis','fire','muscle')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
create index community_reactions_user_idx on public.community_reactions (user_id);

create table public.community_reports (
  id          uuid primary key default gen_random_uuid(),
  message_id  uuid not null references public.community_messages (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason      text check (char_length(reason) <= 500),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null,
  unique (message_id, reporter_id)
);
create index community_reports_open_idx on public.community_reports (created_at) where resolved_at is null;

alter table public.community_members   enable row level security;
alter table public.community_messages  enable row level security;
alter table public.community_reactions enable row level security;
alter table public.community_reports   enable row level security;

-- Server-set timestamps: no app user can backdate or reorder the room (seeding as the database
-- owner may set them).
create or replace function app_private.community_message_defaults()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.created_at := now();
  end if;
  return new;
end $$;
create trigger community_messages_defaults before insert on public.community_messages
  for each row execute function app_private.community_message_defaults();

-- ---------------------------------------------------------------------------------------------
-- Helpers (used by policies)

create or replace function app_private.community_open()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select enabled from public.feature_flags where key = 'community'), false);
$$;

create or replace function app_private.is_community_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select app_private.community_open() and exists (
    select 1 from public.community_members m
    where m.user_id = (select auth.uid()) and m.removed_at is null
  );
$$;

create or replace function app_private.can_post_community()
returns boolean language sql stable security definer set search_path = '' as $$
  select app_private.community_open() and exists (
    select 1 from public.community_members m
    where m.user_id = (select auth.uid()) and m.removed_at is null
      and (m.muted_until is null or m.muted_until <= now())
  );
$$;

grant execute on function app_private.community_open() to authenticated;
grant execute on function app_private.is_community_member() to authenticated;
grant execute on function app_private.can_post_community() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Policies

-- Members: other members (and staff) see display names and status; you always see your own row.
create policy community_members_select on public.community_members for select to authenticated
  using (user_id = (select auth.uid()) or app_private.is_community_member() or app_private.is_staff());
-- No direct writes: join_community / mark_community_read / moderate_community_member.

create policy community_messages_select on public.community_messages for select to authenticated
  using (app_private.is_community_member() or (app_private.community_open() and app_private.is_staff()));
create policy community_messages_insert on public.community_messages for insert to authenticated
  with check (author_id = (select auth.uid()) and app_private.can_post_community());
-- No update policy (messages are not edited). Deletion goes through delete_community_message().

create policy community_reactions_select on public.community_reactions for select to authenticated
  using (app_private.is_community_member() or (app_private.community_open() and app_private.is_staff()));
create policy community_reactions_insert on public.community_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and app_private.can_post_community());
create policy community_reactions_update on public.community_reactions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and app_private.can_post_community());
create policy community_reactions_delete on public.community_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

create policy community_reports_select on public.community_reports for select to authenticated
  using (reporter_id = (select auth.uid()) or app_private.is_staff());
create policy community_reports_update on public.community_reports for update to authenticated
  using (app_private.is_staff()) with check (app_private.is_staff());
-- Reports are created through report_community_message() (it also notifies the administrator).

-- ---------------------------------------------------------------------------------------------
-- Functions

-- Join (or change display name). Clients and staff only; removed members cannot rejoin.
create or replace function public.join_community(p_display_name text, p_guidelines_version text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := btrim(coalesce(p_display_name, ''));
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if not app_private.community_open() then raise exception 'The group chat is closed right now.' using errcode = 'P0001'; end if;
  if not (app_private.has_role('client') or app_private.is_staff()) then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if char_length(v_name) not between 2 and 40 then
    raise exception 'Display name must be 2 to 40 characters.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.community_members where user_id = v_uid and removed_at is not null) then
    raise exception 'Your access to the group chat has been removed.' using errcode = 'P0001';
  end if;
  insert into public.community_members (user_id, display_name, guidelines_version)
  values (v_uid, v_name, p_guidelines_version)
  on conflict (user_id) do update set display_name = excluded.display_name, guidelines_version = excluded.guidelines_version;
end $$;

create or replace function public.mark_community_read()
returns void language sql security definer set search_path = '' as $$
  update public.community_members set last_read_at = now()
  where user_id = (select auth.uid()) and removed_at is null;
$$;

create or replace function public.community_unread_count()
returns int language sql stable security definer set search_path = '' as $$
  select case when not app_private.is_community_member() then 0 else (
    select count(*)::int from public.community_messages c
    where c.author_id <> (select auth.uid())
      and c.created_at > (select m.last_read_at from public.community_members m where m.user_id = (select auth.uid()))
  ) end;
$$;

-- Member list with a staff flag (clients can't read other users' roles directly).
create or replace function public.community_member_list()
returns table (user_id uuid, display_name text, is_staff boolean, joined_at timestamptz, last_read_at timestamptz, muted_until timestamptz, removed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.user_id, m.display_name,
         exists (select 1 from public.user_roles r where r.user_id = m.user_id and r.role in ('mentor','super_admin')),
         m.joined_at,
         case when app_private.is_staff() or m.user_id = (select auth.uid()) then m.last_read_at end,
         case when app_private.is_staff() or m.user_id = (select auth.uid()) then m.muted_until end,
         case when app_private.is_staff() or m.user_id = (select auth.uid()) then m.removed_at end
  from public.community_members m
  where app_private.is_staff()
     or (app_private.is_community_member() and m.removed_at is null);
$$;

-- Delete a message: its author, or staff. Returns the photo path (if any) so the app removes the file.
create or replace function public.delete_community_message(p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_msg public.community_messages;
begin
  select * into v_msg from public.community_messages where id = p_id;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if v_msg.author_id = v_uid then
    if not app_private.is_community_member() then raise exception 'not permitted' using errcode = '42501'; end if;
  elsif not app_private.is_staff() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  delete from public.community_messages where id = p_id;
  if v_msg.author_id <> v_uid then
    insert into public.audit_logs (actor_id, action, entity_type, entity_id, client_id)
    values (v_uid, 'community.message_removed', 'community_message', p_id::text, v_msg.author_id);
  end if;
  return v_msg.photo_path;
end $$;

-- Report a message to the administrator: one report per member per message, plus a priority task.
create or replace function public.report_community_message(p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_new boolean;
begin
  if not app_private.is_community_member() then raise exception 'not permitted' using errcode = '42501'; end if;
  if not exists (select 1 from public.community_messages where id = p_id) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  insert into public.community_reports (message_id, reporter_id, reason)
  values (p_id, v_uid, nullif(btrim(left(coalesce(p_reason, ''), 500)), ''))
  on conflict (message_id, reporter_id) do nothing;
  get diagnostics v_new = row_count;
  if v_new then
    insert into public.mentor_tasks (mentor_id, title, notes, priority, show_in_priorities, due_date)
    select ur.user_id, 'Review a reported group chat message', 'Open Community to review it.', 'high', true, current_date
    from public.user_roles ur where ur.role = 'super_admin';
  end if;
end $$;

-- Staff moderation: mute for N hours, unmute, remove (can't rejoin), restore.
create or replace function public.moderate_community_member(p_user uuid, p_action text, p_hours int default 24)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if not app_private.is_staff() then raise exception 'not permitted' using errcode = '42501'; end if;
  if p_user = v_uid then raise exception 'You can''t moderate yourself.' using errcode = 'P0001'; end if;
  if p_action = 'mute' then
    update public.community_members set muted_until = now() + make_interval(hours => greatest(1, least(coalesce(p_hours, 24), 24 * 30))) where user_id = p_user;
  elsif p_action = 'unmute' then
    update public.community_members set muted_until = null where user_id = p_user;
  elsif p_action = 'remove' then
    update public.community_members set removed_at = now(), removed_by = v_uid where user_id = p_user;
  elsif p_action = 'restore' then
    update public.community_members set removed_at = null, removed_by = null, muted_until = null where user_id = p_user;
  else
    raise exception 'unknown action' using errcode = '22023';
  end if;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, client_id)
  values (v_uid, 'community.member_' || p_action, 'community_member', p_user::text, p_user);
end $$;

-- Administrator switch for the whole room.
create or replace function public.set_community_open(p_open boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app_private.is_admin() then raise exception 'not permitted' using errcode = '42501'; end if;
  update public.feature_flags set enabled = p_open, updated_at = now() where key = 'community';
  insert into public.audit_logs (actor_id, action, entity_type, entity_id)
  values ((select auth.uid()), case when p_open then 'community.opened' else 'community.closed' end, 'feature_flag', 'community');
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.join_community(text, text)', 'public.mark_community_read()', 'public.community_member_list()', 'public.community_unread_count()',
    'public.delete_community_message(uuid)', 'public.report_community_message(uuid, text)',
    'public.moderate_community_member(uuid, text, int)', 'public.set_community_open(boolean)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;

-- Corey asked for the group chat: switch it on. The administrator can close it again at any time.
update public.feature_flags
set enabled = true, description = 'Community group chat (BUILT DAILY Crew)'
where key = 'community';

-- ---------------------------------------------------------------------------------------------
-- Photos bucket (guarded: no-op on plain Postgres used for RLS tests)

do $$
begin
  if not exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    raise notice 'storage schema not present — skipping community bucket';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('community-photos', 'community-photos', false, 5242880, array['image/jpeg'])
  on conflict (id) do nothing;

  execute $p$create policy community_photos_read on storage.objects for select to authenticated
    using (bucket_id = 'community-photos' and (app_private.is_community_member() or app_private.is_staff()))$p$;
  execute $p$create policy community_photos_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'community-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
                and app_private.can_post_community())$p$;
  execute $p$create policy community_photos_delete on storage.objects for delete to authenticated
    using (bucket_id = 'community-photos' and ((storage.foldername(name))[1] = (select auth.uid())::text or app_private.is_staff()))$p$;
end $$;
