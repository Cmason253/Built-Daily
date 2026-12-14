-- Minimal stand-in for the parts of Supabase the migrations depend on, so schema + RLS can be
-- tested on plain PostgreSQL. NOT used in real Supabase projects.
create schema if not exists extensions;
create schema if not exists auth;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
create table if not exists auth.users (
  id uuid primary key,
  email text,
  raw_user_meta_data jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth, extensions, public to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
-- Match current hosted Supabase: tables and functions created by `postgres` are NOT granted to the
-- API roles automatically (authenticated only gets truncate/references/trigger/maintain on tables, and
-- functions are not executable by PUBLIC). Migrations must grant what the app needs (see migration 15).
alter default privileges in schema public grant truncate, references, trigger on tables to authenticated, service_role;
alter default privileges revoke execute on functions from public;
