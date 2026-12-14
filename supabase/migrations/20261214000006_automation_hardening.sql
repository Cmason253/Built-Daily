-- BUILT DAILY — 0006 Automation engine + grants hardening

create table public.automation_rules (
  id                 uuid primary key default gen_random_uuid(),
  key                text not null unique check (key ~ '^[a-z0-9_]{2,64}$'),
  name               text not null,
  enabled            boolean not null default false,
  trigger            text not null check (char_length(trigger) <= 64), -- e.g. 'schedule', 'event:payment_failed'
  channel            text not null check (channel in ('email','sms','in_app','push')),
  audience           text not null check (audience in ('client','mentor','lead','admin')),
  schedule_cron      text,
  timezone           text not null default 'America/Los_Angeles',
  respect_quiet_hours boolean not null default true,
  template_key       text,
  config             jsonb not null default '{}',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create trigger automation_rules_updated_at before update on public.automation_rules
  for each row execute function app_private.set_updated_at();

create table public.automation_logs (
  id               uuid primary key default gen_random_uuid(),
  rule_id          uuid not null references public.automation_rules (id) on delete cascade,
  recipient_id     uuid references public.profiles (id) on delete set null,
  lead_id          uuid references public.leads (id) on delete set null,
  idempotency_key  text not null unique, -- e.g. rule_key:recipient:2026-12-14 → duplicate prevention
  status           text not null check (status in ('queued','sent','failed','skipped','suppressed_quiet_hours')),
  attempt          smallint not null default 1 check (attempt between 1 and 10),
  error            text check (char_length(error) <= 1000),
  scheduled_for    timestamptz not null,
  sent_at          timestamptz,
  created_at       timestamptz not null default now()
);
create index automation_logs_rule_idx on public.automation_logs (rule_id, created_at desc);

-- Defaults ship DISABLED. Nothing is sent to real people until explicitly approved.
insert into public.automation_rules (key, name, trigger, channel, audience, schedule_cron) values
  ('discovery_confirmation',     'Discovery session confirmation',     'event:discovery_booked',     'email',  'lead',   null),
  ('discovery_reminder',         'Discovery session reminder',         'schedule',                   'email',  'lead',   '0 * * * *'),
  ('payment_confirmation',       'Payment confirmation',               'event:payment_succeeded',    'email',  'client', null),
  ('onboarding_reminder',        'Onboarding reminder',                'schedule',                   'email',  'client', '0 9 * * *'),
  ('daily_commitment_reminder',  'Daily commitment reminder',          'schedule',                   'push',   'client', '0 7 * * *'),
  ('evening_checkin_reminder',   'Evening check-in reminder',          'schedule',                   'push',   'client', '0 20 * * *'),
  ('missed_checkin_notice',      'Missed check-in notification',       'schedule',                   'in_app', 'mentor', '15 7 * * 1-5'),
  ('weekly_assessment_reminder', 'Weekly assessment reminder',         'schedule',                   'email',  'client', '0 9 * * 0'),
  ('session_reminder',           'Upcoming mentorship session reminder','schedule',                  'email',  'client', '0 * * * *'),
  ('mentor_morning_briefing',    'Mentor morning briefing',            'schedule',                   'email',  'mentor', '30 7 * * 1-5'),
  ('weekly_client_summary',      'Weekly client summary',              'schedule',                   'in_app', 'mentor', '0 16 * * 0'),
  ('week4_assessment_reminder',  'Week-four assessment reminder',      'schedule',                   'email',  'client', '0 9 * * *'),
  ('week8_graduation_reminder',  'Week-eight graduation reminder',     'schedule',                   'email',  'client', '0 9 * * *'),
  ('renewal_invitation',         'Renewal invitation',                 'event:program_completed',    'email',  'client', null),
  ('failed_payment_notice',      'Failed payment notification',        'event:payment_failed',       'email',  'client', null);

alter table public.automation_rules enable row level security;
alter table public.automation_logs  enable row level security;
create policy automation_rules_admin on public.automation_rules for all to authenticated
  using (app_private.is_admin()) with check (app_private.is_admin());
create policy automation_logs_admin on public.automation_logs for select to authenticated
  using (app_private.is_admin());

-- ---------------------------------------------------------------------------
-- Grants hardening: the anon role gets nothing in public. Marketing pages render
-- server-side and never query client data with the anon key.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke execute on all functions in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from anon;

-- Safety net: fail the migration if any public table is missing RLS.
do $$
declare missing text;
begin
  select string_agg(c.relname, ', ') into missing
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;
  if missing is not null then
    raise exception 'RLS not enabled on: %', missing;
  end if;
end $$;
