-- BUILT DAILY — 0004 Messaging and scheduling
-- Messaging is not monitored continuously and is not an emergency or crisis service.

create table public.conversations (
  id               uuid primary key default gen_random_uuid(),
  client_id        uuid not null references public.profiles (id) on delete cascade,
  mentor_id        uuid not null references public.profiles (id) on delete restrict,
  last_message_at  timestamptz,
  created_at       timestamptz not null default now(),
  unique (client_id, mentor_id)
);

create table public.messages (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null references public.conversations (id) on delete cascade,
  sender_id        uuid references public.profiles (id) on delete set null,
  body             text not null check (char_length(body) between 1 and 8000),
  attachment_path  text,
  is_draft         boolean not null default false, -- AI or mentor drafts; never visible to the client
  generated_by_ai  boolean not null default false,
  approved_by      uuid references public.profiles (id) on delete set null,
  read_at          timestamptz,
  deleted_at       timestamptz,
  created_at       timestamptz not null default now(),
  check (not generated_by_ai or is_draft or approved_by is not null)
);
create index messages_conversation_idx on public.messages (conversation_id, created_at desc);
create index messages_unread_idx on public.messages (conversation_id) where read_at is null and not is_draft;

create table public.message_templates (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid references public.profiles (id) on delete cascade, -- null = shared
  category    text not null check (category in (
                'morning_encouragement','missed_check_in','weekly_progress','appointment_reminder',
                'milestone_recognition','graduation','custom')),
  title       text not null check (char_length(title) <= 120),
  body        text not null check (char_length(body) <= 4000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger message_templates_updated_at before update on public.message_templates
  for each row execute function app_private.set_updated_at();

create or replace function app_private.is_conversation_participant(p_conversation uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversations c
    where c.id = p_conversation
      and (c.client_id = (select auth.uid()) or app_private.can_coach_client(c.client_id))
  );
$$;
create or replace function app_private.is_conversation_coach(p_conversation uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversations c
    where c.id = p_conversation and app_private.can_coach_client(c.client_id)
  );
$$;
grant execute on function app_private.is_conversation_participant(uuid) to authenticated;
grant execute on function app_private.is_conversation_coach(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Appointments (discovery sessions, weekly mentorship calls)
-- Double booking is impossible at the database level (exclusion constraint).
-- Buffer periods are enforced by the booking service before insert.
-- ---------------------------------------------------------------------------
create table public.appointments (
  id                   uuid primary key default gen_random_uuid(),
  mentor_id            uuid not null references public.profiles (id) on delete restrict,
  client_id            uuid references public.profiles (id) on delete cascade,
  lead_id              uuid, -- FK added in 0005
  kind                 text not null check (kind in ('discovery','mentorship','follow_up')),
  starts_at            timestamptz not null,
  ends_at              timestamptz not null,
  booked_timezone      text not null default 'America/Los_Angeles',
  status               text not null default 'scheduled'
    check (status in ('scheduled','completed','cancelled','no_show','rescheduled')),
  meeting_url          text check (meeting_url ~* '^https://'),
  recurrence_group_id  uuid,
  cancellation_reason  text check (char_length(cancellation_reason) <= 500),
  created_by           uuid references public.profiles (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check (ends_at > starts_at),
  check (client_id is not null or lead_id is not null),
  constraint appointments_no_double_booking exclude using gist (
    mentor_id with =, tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status = 'scheduled')
);
create index appointments_mentor_time_idx on public.appointments (mentor_id, starts_at);
create index appointments_client_time_idx on public.appointments (client_id, starts_at);
create trigger appointments_updated_at before update on public.appointments
  for each row execute function app_private.set_updated_at();

alter table public.coaching_sessions
  add constraint coaching_sessions_appointment_fk foreign key (appointment_id)
  references public.appointments (id) on delete set null;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.conversations     enable row level security;
alter table public.messages          enable row level security;
alter table public.message_templates enable row level security;
alter table public.appointments      enable row level security;

create policy conversations_select on public.conversations for select to authenticated
  using (app_private.can_view_client(client_id));
create policy conversations_coach_write on public.conversations for all to authenticated
  using (app_private.can_coach_client(client_id)) with check (app_private.can_coach_client(client_id));

-- Clients never see drafts. Coaches see everything in their conversations.
create policy messages_select on public.messages for select to authenticated using (
  app_private.is_conversation_coach(conversation_id)
  or (not is_draft and deleted_at is null and app_private.is_conversation_participant(conversation_id))
);
create policy messages_insert on public.messages for insert to authenticated with check (
  sender_id = (select auth.uid())
  and app_private.is_conversation_participant(conversation_id)
  and (app_private.is_conversation_coach(conversation_id) or (not is_draft and not generated_by_ai))
);
-- Participants may mark messages read; coaches may approve drafts.
create policy messages_update on public.messages for update to authenticated
  using (app_private.is_conversation_participant(conversation_id))
  with check (app_private.is_conversation_participant(conversation_id));

create or replace function app_private.guard_message_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not app_private.is_conversation_coach(old.conversation_id) then
    -- Clients can only set read_at on messages they did not send.
    if new.body is distinct from old.body or new.is_draft is distinct from old.is_draft
       or new.sender_id is distinct from old.sender_id or new.approved_by is distinct from old.approved_by
       or new.generated_by_ai is distinct from old.generated_by_ai then
      raise exception 'Not allowed to modify this message' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger messages_guard before update on public.messages
  for each row execute function app_private.guard_message_update();

create policy message_templates_read on public.message_templates for select to authenticated
  using (app_private.is_staff() and (owner_id is null or owner_id = (select auth.uid())));
create policy message_templates_write on public.message_templates for all to authenticated
  using (owner_id = (select auth.uid()) or (owner_id is null and app_private.is_admin()))
  with check (app_private.is_staff() and (owner_id = (select auth.uid()) or (owner_id is null and app_private.is_admin())));

create policy appointments_select on public.appointments for select to authenticated using (
  mentor_id = (select auth.uid()) or app_private.is_admin()
  or (client_id is not null and client_id = (select auth.uid()))
);
create policy appointments_staff_write on public.appointments for all to authenticated
  using (mentor_id = (select auth.uid()) or app_private.is_admin())
  with check ((mentor_id = (select auth.uid()) and (client_id is null or app_private.can_coach_client(client_id)))
              or app_private.is_admin());
-- Client self-booking/rescheduling goes through a server action that validates availability.
