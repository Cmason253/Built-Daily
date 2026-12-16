-- BUILT DAILY — 0028 Daily execution timeline
-- Commitments gain a scheduled time, a section of the day, an optional reminder and a per-commitment
-- "client may adjust" switch. Nothing about completions or schedule history changes: existing
-- commitments simply have no time yet and show under "Anytime" until the mentor sets one.

alter table public.habits
  add column if not exists scheduled_time    time,
  add column if not exists day_block         text check (day_block in ('morning','work','family','evening')),
  add column if not exists client_can_adjust boolean not null default false;
-- reminder_time (from 0002) is the local time to send the commitment reminder; null = no reminder.

-- Clients can't update commitments directly (RLS). This is the one narrow path:
--   * the reminder: always theirs to turn on/off or move;
--   * the time and section: only when their mentor allowed it on that commitment.
create or replace function public.adjust_my_commitment(
  p_habit uuid, p_time time, p_block text, p_reminder time, p_set_schedule boolean
) returns void language plpgsql security definer set search_path = '' as $$
declare h public.habits%rowtype;
begin
  select * into h from public.habits where id = p_habit for update;
  if not found or h.client_id is distinct from (select auth.uid()) or not h.is_active then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if p_block is not null and p_block not in ('morning','work','family','evening') then
    raise exception 'invalid section' using errcode = '22023';
  end if;
  if p_set_schedule then
    if not h.client_can_adjust and (p_time is distinct from h.scheduled_time or p_block is distinct from h.day_block) then
      raise exception 'not permitted' using errcode = '42501';
    end if;
    update public.habits set scheduled_time = p_time, day_block = p_block, reminder_time = p_reminder, updated_at = now() where id = p_habit;
  else
    update public.habits set reminder_time = p_reminder, updated_at = now() where id = p_habit;
  end if;
end $$;
revoke all on function public.adjust_my_commitment(uuid, time, text, time, boolean) from public, anon;
grant execute on function public.adjust_my_commitment(uuid, time, text, time, boolean) to authenticated;

-- Commitment reminders are pushes. The delivery mode (Preview/Live) still decides whether clients get them.
alter table public.automation_logs drop constraint if exists automation_logs_channel_check;
alter table public.automation_logs add constraint automation_logs_channel_check check (channel in ('email','in_app','push'));
insert into public.automation_rules (key, name, enabled, trigger, channel, audience) values
  ('event_commitment_reminder', 'Commitment reminders', true, 'schedule:commitment_time', 'push', 'client')
on conflict (key) do nothing;
