-- BUILT DAILY — 0023 Automated reminders
-- The runner (/api/cron/automations, called hourly by pg_cron) reads automation_rules, works out who is
-- due, and records every attempt in automation_logs (unique idempotency_key = no duplicates).
-- Safety: rules ship disabled, and the global delivery mode starts at 'preview' — client emails go to
-- the administrator instead, labelled with who they would have gone to. Only the administrator can
-- switch to 'live'.

-- Clients can turn reminder emails off (transactional account emails are unaffected).
alter table public.client_profiles add column if not exists reminder_emails boolean not null default true;

-- 'preview' = rendered and delivered to the administrator only.
alter table public.automation_logs drop constraint if exists automation_logs_status_check;
alter table public.automation_logs add constraint automation_logs_status_check
  check (status in ('queued','sent','failed','skipped','suppressed_quiet_hours','preview'));
alter table public.automation_logs add column if not exists channel text check (channel in ('email','in_app'));
alter table public.automation_logs add column if not exists subject text check (char_length(subject) <= 200);
create index if not exists automation_logs_recent_idx on public.automation_logs (created_at desc);

insert into public.application_settings (key, value, description) values
  ('automations.delivery_mode', '"preview"', 'off | preview | live. Preview sends client messages to the administrator only.')
on conflict (key) do nothing;

-- Implemented reminders: channel and default local send time. Everything stays disabled until switched on.
update public.automation_rules set channel = 'email', config = config || '{"time":"07:00"}' where key = 'daily_commitment_reminder';
update public.automation_rules set channel = 'email', config = config || '{"time":"19:30"}' where key = 'evening_checkin_reminder';
update public.automation_rules set channel = 'email', config = config || '{"hoursBefore":24}' where key = 'session_reminder';
update public.automation_rules set channel = 'email', config = config || '{"time":"09:00"}' where key = 'onboarding_reminder';
update public.automation_rules set channel = 'email', config = config || '{"time":"09:00"}' where key = 'weekly_assessment_reminder';
update public.automation_rules set channel = 'in_app' where key = 'missed_checkin_notice';
update public.automation_rules set channel = 'email' where key = 'mentor_morning_briefing';


-- Secrets for the hourly job, kept in Supabase Vault (never in the repo): the token pg_cron sends to
-- /api/cron/automations, and optionally the Resend API key. Only the server's service role can read them.
-- Dynamic SQL so environments without Vault (local tests) simply get null.
create or replace function public.automation_secret(p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  if p_name not in ('cron_token', 'resend_api_key') then return null; end if;
  if not exists (select 1 from pg_namespace where nspname = 'vault') then return null; end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into v using 'built_daily_' || p_name;
  return v;
end $$;
revoke all on function public.automation_secret(text) from public, anon, authenticated;
grant execute on function public.automation_secret(text) to service_role;
