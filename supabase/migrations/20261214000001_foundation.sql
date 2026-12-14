-- BUILT DAILY — 0001 Foundation
-- Identity, roles, assignments, settings, feature flags, consent, audit.
-- Conventions:
--   * Every table has RLS enabled (deny by default) and explicit policies.
--   * Instants are timestamptz (UTC). Calendar days are `date` in the client's time zone.
--   * Authorization helpers live in schema app_private (not exposed through the API).

create extension if not exists pgcrypto with schema extensions;
create extension if not exists btree_gist with schema extensions;

create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- updated_at trigger
-- ---------------------------------------------------------------------------
create or replace function app_private.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Roles
-- ---------------------------------------------------------------------------
create table public.roles (
  key         text primary key check (key ~ '^[a-z_]{2,32}$'),
  name        text not null,
  description text,
  created_at  timestamptz not null default now()
);

insert into public.roles (key, name, description) values
  ('super_admin', 'Super Administrator', 'Founder. Full access including financials and settings.'),
  ('mentor',      'Mentor',              'Coaches assigned clients only.'),
  ('client',      'Client',              'Accesses only their own data.');

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users — Supabase Auth owns credentials)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                     uuid primary key references auth.users (id) on delete cascade,
  email                  text not null check (char_length(email) between 3 and 320),
  full_name              text not null check (char_length(full_name) between 1 and 120),
  preferred_name         text check (char_length(preferred_name) <= 60),
  avatar_path            text,
  phone                  text check (char_length(phone) <= 32),
  timezone               text not null default 'America/Los_Angeles' check (char_length(timezone) <= 64),
  pronouns               text check (char_length(pronouns) <= 32),
  deactivated_at         timestamptz,
  deletion_requested_at  timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (lower(email));
create trigger profiles_updated_at before update on public.profiles
  for each row execute function app_private.set_updated_at();

create table public.user_roles (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  role       text not null references public.roles (key),
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);
create index user_roles_role_idx on public.user_roles (role);

-- Mentor ↔ client relationship. One active primary mentor per client.
create table public.mentor_client_assignments (
  id          uuid primary key default gen_random_uuid(),
  mentor_id   uuid not null references public.profiles (id) on delete restrict,
  client_id   uuid not null references public.profiles (id) on delete cascade,
  is_primary  boolean not null default true,
  started_at  timestamptz not null default now(),
  ended_at    timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (mentor_id <> client_id),
  check (ended_at is null or ended_at >= started_at)
);
create unique index mca_one_active_primary on public.mentor_client_assignments (client_id)
  where ended_at is null and is_primary;
create index mca_mentor_active_idx on public.mentor_client_assignments (mentor_id) where ended_at is null;
create trigger mca_updated_at before update on public.mentor_client_assignments
  for each row execute function app_private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Authorization helpers (SECURITY DEFINER, empty search_path, stable)
-- ---------------------------------------------------------------------------
create or replace function app_private.has_role(p_role text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = (select auth.uid()) and ur.role = p_role and p.deactivated_at is null
  );
$$;

create or replace function app_private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select app_private.has_role('super_admin');
$$;

create or replace function app_private.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select app_private.has_role('super_admin') or app_private.has_role('mentor');
$$;

create or replace function app_private.is_assigned_mentor(p_client uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select app_private.has_role('mentor') and exists (
    select 1 from public.mentor_client_assignments a
    where a.client_id = p_client and a.mentor_id = (select auth.uid()) and a.ended_at is null
  );
$$;

-- Can coach (write coaching data for) this client.
create or replace function app_private.can_coach_client(p_client uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select app_private.is_admin() or app_private.is_assigned_mentor(p_client);
$$;

-- Can read this client's (non-private) data.
create or replace function app_private.can_view_client(p_client uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_client = (select auth.uid()) or app_private.can_coach_client(p_client);
$$;

-- Is this profile the client's active mentor (lets clients read their mentor's profile).
create or replace function app_private.is_my_mentor(p_mentor uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.mentor_client_assignments a
    where a.client_id = (select auth.uid()) and a.mentor_id = p_mentor and a.ended_at is null
  );
$$;

revoke all on all functions in schema app_private from public;
grant execute on all functions in schema app_private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- New auth user → profile. No role is granted automatically: roles are
-- assigned by the enrollment workflow or an administrator (service role).
-- ---------------------------------------------------------------------------
create or replace function app_private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, timezone)
  values (
    new.id,
    new.email,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)),
    coalesce(nullif(new.raw_user_meta_data ->> 'timezone', ''), 'America/Los_Angeles')
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function app_private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Client profile (coaching-specific attributes + feature preferences)
-- ---------------------------------------------------------------------------
create table public.client_profiles (
  client_id                    uuid primary key references public.profiles (id) on delete cascade,
  status                       text not null default 'on_track'
    check (status in ('on_track','needs_check_in','priority_follow_up','paused','graduated')),
  occupation                   text check (char_length(occupation) <= 120),
  is_business_owner            boolean,
  primary_goals                text[] not null default '{}',
  faith_commitments_enabled    boolean not null default false,
  nutrition_features_enabled   boolean not null default true,
  weight_features_enabled      boolean not null default true,
  ai_processing_enabled        boolean not null default false, -- also requires consent_records + global flag
  created_at                   timestamptz not null default now(),
  updated_at                   timestamptz not null default now()
);
create trigger client_profiles_updated_at before update on public.client_profiles
  for each row execute function app_private.set_updated_at();

-- Clients may edit their own preferences but not their mentor-assigned status.
create or replace function app_private.guard_client_profile_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not app_private.can_coach_client(old.client_id) then
    if new.status is distinct from old.status then
      raise exception 'Only the mentor can change client status' using errcode = '42501';
    end if;
    -- AI processing can only be switched on together with a recorded consent.
    if new.ai_processing_enabled and not old.ai_processing_enabled and not exists (
      select 1 from public.consent_records c
      where c.user_id = old.client_id and c.consent_type = 'ai_processing'
        and c.granted and c.revoked_at is null
    ) then
      raise exception 'AI processing requires recorded consent' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Mentor settings (working hours, review times — all configurable)
-- Defaults: Mon–Fri, morning review 07:30, afternoon review 16:30,
-- weekly preparation Sunday, Saturday unavailable (Shabbat).
-- ---------------------------------------------------------------------------
create table public.mentor_settings (
  mentor_id                 uuid primary key references public.profiles (id) on delete cascade,
  timezone                  text not null default 'America/Los_Angeles',
  working_days              smallint[] not null default '{1,2,3,4,5}',
  unavailable_days          smallint[] not null default '{6}',
  workday_start             time not null default '07:00',
  workday_end               time not null default '17:30',
  morning_review_time       time not null default '07:30',
  afternoon_review_time     time not null default '16:30',
  weekly_prep_day           smallint not null default 0 check (weekly_prep_day between 0 and 6),
  session_duration_minutes  smallint not null default 45 check (session_duration_minutes between 15 and 180),
  buffer_minutes            smallint not null default 15 check (buffer_minutes between 0 and 120),
  away_message              text check (char_length(away_message) <= 1000),
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  check (working_days <@ '{0,1,2,3,4,5,6}'::smallint[]),
  check (unavailable_days <@ '{0,1,2,3,4,5,6}'::smallint[]),
  check (workday_end > workday_start)
);
create trigger mentor_settings_updated_at before update on public.mentor_settings
  for each row execute function app_private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Application settings & feature flags
-- ---------------------------------------------------------------------------
create table public.application_settings (
  key         text primary key check (key ~ '^[a-z0-9_.]{2,64}$'),
  value       jsonb not null,
  description text,
  updated_by  uuid references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now()
);
create trigger application_settings_updated_at before update on public.application_settings
  for each row execute function app_private.set_updated_at();

insert into public.application_settings (key, value, description) values
  ('company.name',          '"BUILT DAILY"',                    'Display name'),
  ('company.tagline',       '"MIND. BODY. PURPOSE."',          'Primary tagline'),
  ('company.timezone',      '"America/Los_Angeles"',            'Business time zone'),
  ('company.contact_email', '"hello@example.com"',              'Public contact email (placeholder)'),
  ('brand.colors',          '{"accent":"#C5A76D","background":"#0D0D0D"}', 'Brand colors'),
  ('policies.cancellation_hours', '24',                         'Minimum notice for free rescheduling'),
  ('retention.inactive_client_months', '24',                    'Months after graduation before data is purged (pending legal review)');

create table public.feature_flags (
  key         text primary key check (key ~ '^[a-z0-9_]{2,64}$'),
  enabled     boolean not null default false,
  description text,
  updated_at  timestamptz not null default now()
);
create trigger feature_flags_updated_at before update on public.feature_flags
  for each row execute function app_private.set_updated_at();

insert into public.feature_flags (key, enabled, description) values
  ('brotherhood_membership', false, 'Recurring $199/mo community membership'),
  ('community',              false, 'Discussion groups / member directory'),
  ('group_coaching',         false, 'Group mentorship sessions'),
  ('course_library',         false, 'Courses & educational video library'),
  ('multiple_mentors',       false, 'Additional mentors and assignments UI'),
  ('ai_assistant',           false, 'AI administrative assistant (requires per-client consent)'),
  ('live_payments',          false, 'Stripe live mode. Test mode only until explicitly approved'),
  ('outbound_messaging',     false, 'Send real emails/SMS. Off until explicitly approved');

-- ---------------------------------------------------------------------------
-- Consent (append-only ledger) and audit log
-- ---------------------------------------------------------------------------
create table public.consent_records (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  consent_type  text not null check (consent_type in (
                  'coaching_agreement','privacy_policy','coaching_scope','communication_boundaries',
                  'ai_processing','progress_photos','body_measurements','marketing_email','sms')),
  document_version text not null check (char_length(document_version) <= 32),
  granted       boolean not null,
  granted_at    timestamptz not null default now(),
  revoked_at    timestamptz,
  source        text not null default 'app' check (source in ('app','onboarding','admin','import')),
  created_at    timestamptz not null default now()
);
create index consent_records_user_type_idx on public.consent_records (user_id, consent_type, granted_at desc);

create trigger client_profiles_guard before update on public.client_profiles
  for each row execute function app_private.guard_client_profile_update();

-- Audit log: metadata only — never message bodies, notes, photos or assessment answers.
create table public.audit_logs (
  id           bigint generated always as identity primary key,
  actor_id     uuid references public.profiles (id) on delete set null,
  action       text not null check (char_length(action) <= 64),
  entity_type  text not null check (char_length(entity_type) <= 64),
  entity_id    text,
  client_id    uuid references public.profiles (id) on delete set null,
  metadata     jsonb not null default '{}',
  created_at   timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_client_idx on public.audit_logs (client_id, created_at desc);

-- Callable by authenticated users; the actor is always auth.uid(), never caller-supplied.
create or replace function public.write_audit_log(
  p_action text, p_entity_type text, p_entity_id text, p_client_id uuid, p_metadata jsonb default '{}'
) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, client_id, metadata)
  values ((select auth.uid()), p_action, p_entity_type, p_entity_id, p_client_id, coalesce(p_metadata, '{}'));
end $$;
revoke all on function public.write_audit_log(text, text, text, uuid, jsonb) from public, anon;
grant execute on function public.write_audit_log(text, text, text, uuid, jsonb) to authenticated, service_role;

-- Data subject requests (export / deletion) — processed by a server job.
create table public.data_requests (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  kind          text not null check (kind in ('export','deletion')),
  status        text not null default 'requested' check (status in ('requested','in_progress','completed','rejected')),
  requested_at  timestamptz not null default now(),
  processed_at  timestamptz,
  processed_by  uuid references public.profiles (id) on delete set null,
  notes         text
);
create index data_requests_user_idx on public.data_requests (user_id);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.roles                     enable row level security;
alter table public.profiles                  enable row level security;
alter table public.user_roles                enable row level security;
alter table public.mentor_client_assignments enable row level security;
alter table public.client_profiles           enable row level security;
alter table public.mentor_settings           enable row level security;
alter table public.application_settings      enable row level security;
alter table public.feature_flags             enable row level security;
alter table public.consent_records           enable row level security;
alter table public.audit_logs                enable row level security;
alter table public.data_requests             enable row level security;

create policy roles_read on public.roles for select to authenticated using (true);

create policy profiles_select on public.profiles for select to authenticated using (
  id = (select auth.uid())
  or app_private.is_admin()
  or app_private.is_assigned_mentor(id)
  or app_private.is_my_mentor(id)
);
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy profiles_admin_all on public.profiles for all to authenticated
  using (app_private.is_admin()) with check (app_private.is_admin());

create policy user_roles_select on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or app_private.is_admin());
create policy user_roles_admin_write on public.user_roles for all to authenticated
  using (app_private.is_admin()) with check (app_private.is_admin());

create policy mca_select on public.mentor_client_assignments for select to authenticated using (
  mentor_id = (select auth.uid()) or client_id = (select auth.uid()) or app_private.is_admin()
);
create policy mca_admin_write on public.mentor_client_assignments for all to authenticated
  using (app_private.is_admin()) with check (app_private.is_admin());

create policy client_profiles_select on public.client_profiles for select to authenticated
  using (app_private.can_view_client(client_id));
create policy client_profiles_update on public.client_profiles for update to authenticated
  using (app_private.can_view_client(client_id)) with check (app_private.can_view_client(client_id));
create policy client_profiles_insert on public.client_profiles for insert to authenticated
  with check (app_private.can_coach_client(client_id) or app_private.is_admin());

create policy mentor_settings_own on public.mentor_settings for all to authenticated
  using (mentor_id = (select auth.uid()) or app_private.is_admin())
  with check (mentor_id = (select auth.uid()) or app_private.is_admin());

create policy app_settings_read on public.application_settings for select to authenticated using (true);
create policy app_settings_admin on public.application_settings for all to authenticated
  using (app_private.is_admin()) with check (app_private.is_admin());

create policy feature_flags_read on public.feature_flags for select to authenticated using (true);
create policy feature_flags_admin on public.feature_flags for all to authenticated
  using (app_private.is_admin()) with check (app_private.is_admin());

-- Consent is append-only for the subject; revocation is a new row or revoked_at set by self.
create policy consent_select on public.consent_records for select to authenticated
  using (app_private.can_view_client(user_id));
create policy consent_insert_self on public.consent_records for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy consent_revoke_self on public.consent_records for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy audit_admin_read on public.audit_logs for select to authenticated using (app_private.is_admin());
-- No insert/update/delete policies: writes only via write_audit_log() or service role.

create policy data_requests_select on public.data_requests for select to authenticated
  using (user_id = (select auth.uid()) or app_private.is_admin());
create policy data_requests_insert_self on public.data_requests for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'requested');
create policy data_requests_admin on public.data_requests for update to authenticated
  using (app_private.is_admin()) with check (app_private.is_admin());
