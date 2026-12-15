-- BUILT DAILY — 0024 Instant notifications (push + email)
-- When something happens (a message, a plan update, a check-in request), the recipient gets a push
-- notification on their devices and a short email ("You have a new message") — never the content.
-- Follows the delivery mode from 0023: off = nothing; preview = client-bound email goes to the
-- administrator and client push is held; live = everyone.

-- Per-user email preference for instant notifications (reminders have their own switch).
create table public.notification_preferences (
  user_id        uuid primary key references public.profiles (id) on delete cascade,
  email_updates  boolean not null default true,
  updated_at     timestamptz not null default now()
);
alter table public.notification_preferences enable row level security;
create policy notification_prefs_own on public.notification_preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update on public.notification_preferences to authenticated;

-- Web push subscriptions, one per browser/device. Endpoint + keys come from the browser's PushManager.
create table public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  endpoint    text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh      text not null check (char_length(p256dh) <= 200),
  auth        text not null check (char_length(auth) <= 100),
  user_agent  text check (char_length(user_agent) <= 300),
  created_at  timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy push_subs_own_read on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy push_subs_own_insert on public.push_subscriptions for insert to authenticated with check (user_id = (select auth.uid()));
create policy push_subs_own_delete on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));
grant select, insert, delete on public.push_subscriptions to authenticated;

-- Event notification rules (on by default; the delivery mode still gates who actually receives them).
insert into public.automation_rules (key, name, enabled, trigger, channel, audience) values
  ('event_new_message',    'New message',             true, 'event:message_sent',     'email', 'client'),
  ('event_portal_update',  'Mentor updated your plan', true, 'event:portal_updated',   'email', 'client'),
  ('event_client_activity','Client activity',          true, 'event:client_activity',  'email', 'mentor')
on conflict (key) do nothing;

-- Push signing key lives in Vault next to the job secrets.
create or replace function public.automation_secret(p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  if p_name not in ('cron_token', 'resend_api_key', 'vapid_private_key') then return null; end if;
  if not exists (select 1 from pg_namespace where nspname = 'vault') then return null; end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into v using 'built_daily_' || p_name;
  return v;
end $$;
revoke all on function public.automation_secret(text) from public, anon, authenticated;
grant execute on function public.automation_secret(text) to service_role;
