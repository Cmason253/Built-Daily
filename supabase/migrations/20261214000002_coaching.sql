-- BUILT DAILY — 0002 Coaching core
-- Programs, enrollments, onboarding, assessments, goals, habits (accountability engine),
-- check-ins, coaching sessions, notes, assignments, mentor tasks, priority decisions,
-- availability, resources, notifications.

-- ---------------------------------------------------------------------------
-- Program templates (editable eight-week framework)
-- ---------------------------------------------------------------------------
create table public.program_templates (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (char_length(name) between 2 and 120),
  description     text,
  duration_weeks  smallint not null default 8 check (duration_weeks between 1 and 52),
  is_default      boolean not null default false,
  archived_at     timestamptz,
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create unique index program_templates_one_default on public.program_templates (is_default) where is_default;
create trigger program_templates_updated_at before update on public.program_templates
  for each row execute function app_private.set_updated_at();

create table public.program_weeks (
  id            uuid primary key default gen_random_uuid(),
  template_id   uuid not null references public.program_templates (id) on delete cascade,
  week_number   smallint not null check (week_number between 1 and 52),
  title         text not null check (char_length(title) <= 120),
  focus_areas   text[] not null default '{}',
  content       jsonb not null default '[]', -- lessons, assignments, documents, videos
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (template_id, week_number)
);
create trigger program_weeks_updated_at before update on public.program_weeks
  for each row execute function app_private.set_updated_at();

-- Sellable coaching programs (e.g. "Eight-Week Private Mentorship").
create table public.coaching_programs (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9-]{2,64}$'),
  name         text not null,
  description  text,
  template_id  uuid references public.program_templates (id) on delete set null,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger coaching_programs_updated_at before update on public.coaching_programs
  for each row execute function app_private.set_updated_at();

create table public.program_enrollments (
  id           uuid primary key default gen_random_uuid(),
  client_id    uuid not null references public.profiles (id) on delete cascade,
  program_id   uuid not null references public.coaching_programs (id) on delete restrict,
  template_id  uuid references public.program_templates (id) on delete set null,
  mentor_id    uuid references public.profiles (id) on delete set null,
  start_date   date not null,
  end_date     date not null,
  status       text not null default 'pending'
    check (status in ('pending','active','paused','completed','cancelled')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (end_date > start_date)
);
create unique index program_enrollments_one_active on public.program_enrollments (client_id)
  where status in ('active','paused');
create index program_enrollments_mentor_idx on public.program_enrollments (mentor_id, status);
create trigger program_enrollments_updated_at before update on public.program_enrollments
  for each row execute function app_private.set_updated_at();

-- Per-client customization of each week (copied from the template at enrollment).
create table public.enrollment_weeks (
  id             uuid primary key default gen_random_uuid(),
  enrollment_id  uuid not null references public.program_enrollments (id) on delete cascade,
  client_id      uuid not null references public.profiles (id) on delete cascade,
  week_number    smallint not null check (week_number between 1 and 52),
  title          text not null,
  focus_areas    text[] not null default '{}',
  content        jsonb not null default '[]',
  mentor_notes   text, -- private to mentor; never selected for clients by the app
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (enrollment_id, week_number)
);
create trigger enrollment_weeks_updated_at before update on public.enrollment_weeks
  for each row execute function app_private.set_updated_at();

create table public.client_onboarding (
  client_id      uuid primary key references public.profiles (id) on delete cascade,
  enrollment_id  uuid references public.program_enrollments (id) on delete set null,
  steps          jsonb not null default '{}', -- { "accept_agreement": "2026-…", … }
  completed_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create trigger client_onboarding_updated_at before update on public.client_onboarding
  for each row execute function app_private.set_updated_at();

-- Non-clinical personal development self-assessment (1–10). Onboarding, week 4, week 8.
create table public.client_assessments (
  id                    uuid primary key default gen_random_uuid(),
  client_id             uuid not null references public.profiles (id) on delete cascade,
  enrollment_id         uuid references public.program_enrollments (id) on delete set null,
  kind                  text not null check (kind in ('onboarding','week_4','week_8','custom')),
  due_date              date not null,
  completed_at          timestamptz,
  mental_wellbeing      smallint check (mental_wellbeing between 1 and 10),
  physical_fitness      smallint check (physical_fitness between 1 and 10),
  nutrition_habits      smallint check (nutrition_habits between 1 and 10),
  personal_discipline   smallint check (personal_discipline between 1 and 10),
  professional_fulfillment smallint check (professional_fulfillment between 1 and 10),
  work_life_balance     smallint check (work_life_balance between 1 and 10),
  self_confidence       smallint check (self_confidence between 1 and 10),
  personal_direction    smallint check (personal_direction between 1 and 10),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create unique index client_assessments_kind_once on public.client_assessments (enrollment_id, kind)
  where kind <> 'custom';
create index client_assessments_client_idx on public.client_assessments (client_id, due_date);
create trigger client_assessments_updated_at before update on public.client_assessments
  for each row execute function app_private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Goals
-- ---------------------------------------------------------------------------
create table public.goals (
  id                  uuid primary key default gen_random_uuid(),
  client_id           uuid not null references public.profiles (id) on delete cascade,
  pillar              text not null check (pillar in ('mind','body','purpose')),
  category            text not null default 'personal' check (category in (
                        'business','career','leadership','professional_habit','productivity',
                        'financial_literacy','skill','fitness','personal','mindset','family')),
  title               text not null check (char_length(title) between 2 and 160),
  description         text check (char_length(description) <= 4000),
  why                 text check (char_length(why) <= 2000),
  measurable_outcome  text check (char_length(measurable_outcome) <= 500),
  target_date         date,
  progress_pct        smallint not null default 0 check (progress_pct between 0 and 100),
  status              text not null default 'active' check (status in ('active','achieved','paused','dropped')),
  is_primary          boolean not null default false,
  created_by          uuid references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index goals_client_idx on public.goals (client_id, status);
create trigger goals_updated_at before update on public.goals
  for each row execute function app_private.set_updated_at();

create table public.goal_milestones (
  id            uuid primary key default gen_random_uuid(),
  goal_id       uuid not null references public.goals (id) on delete cascade,
  client_id     uuid not null references public.profiles (id) on delete cascade,
  title         text not null check (char_length(title) <= 200),
  due_date      date,
  completed_at  timestamptz,
  sort_order    smallint not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index goal_milestones_goal_idx on public.goal_milestones (goal_id, sort_order);
create trigger goal_milestones_updated_at before update on public.goal_milestones
  for each row execute function app_private.set_updated_at();

-- Keep denormalized client_id honest.
create or replace function app_private.milestone_client_matches_goal()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.client_id is distinct from (select g.client_id from public.goals g where g.id = new.goal_id) then
    raise exception 'milestone client_id must match goal client_id' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger goal_milestones_client_check before insert or update on public.goal_milestones
  for each row execute function app_private.milestone_client_matches_goal();

-- ---------------------------------------------------------------------------
-- Accountability engine: habits (commitments), schedules, completions, rest days
-- ---------------------------------------------------------------------------
create table public.habits (
  id               uuid primary key default gen_random_uuid(),
  client_id        uuid not null references public.profiles (id) on delete cascade,
  created_by       uuid references public.profiles (id) on delete set null,
  title            text not null check (char_length(title) between 2 and 120),
  description      text check (char_length(description) <= 1000),
  pillar           text not null check (pillar in ('mind','body','purpose','faith')),
  category         text check (char_length(category) <= 40),
  completion_type  text not null default 'checkbox'
    check (completion_type in ('checkbox','number','duration','text','photo')),
  target_value     numeric(10,2) check (target_value is null or target_value > 0),
  target_unit      text check (char_length(target_unit) <= 20),
  is_workout       boolean not null default false,
  allow_client_notes boolean not null default true,
  reminder_time    time,
  start_date       date not null,
  end_date         date,
  is_active        boolean not null default true,
  sort_order       smallint not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);
create index habits_client_active_idx on public.habits (client_id) where is_active;
create trigger habits_updated_at before update on public.habits
  for each row execute function app_private.set_updated_at();

create table public.habit_schedules (
  id              uuid primary key default gen_random_uuid(),
  habit_id        uuid not null references public.habits (id) on delete cascade,
  client_id       uuid not null references public.profiles (id) on delete cascade,
  frequency       text not null check (frequency in ('daily','weekly','one_time')),
  days_of_week    smallint[] not null default '{0,1,2,3,4,5,6}',
  one_time_date   date,
  effective_from  date not null,
  effective_to    date,
  created_at      timestamptz not null default now(),
  check (days_of_week <@ '{0,1,2,3,4,5,6}'::smallint[]),
  check (frequency <> 'one_time' or one_time_date is not null),
  check (effective_to is null or effective_to >= effective_from)
);
create index habit_schedules_habit_idx on public.habit_schedules (habit_id, effective_from);

create table public.habit_completions (
  id               uuid primary key default gen_random_uuid(),
  habit_id         uuid not null references public.habits (id) on delete cascade,
  client_id        uuid not null references public.profiles (id) on delete cascade,
  completion_date  date not null,
  status           text not null check (status in ('completed','missed','excused','rescheduled')),
  value_numeric    numeric(10,2),
  text_response    text check (char_length(text_response) <= 2000),
  photo_path       text,
  client_note      text check (char_length(client_note) <= 1000),
  recorded_by      uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (habit_id, completion_date)
);
create index habit_completions_client_date_idx on public.habit_completions (client_id, completion_date);
create trigger habit_completions_updated_at before update on public.habit_completions
  for each row execute function app_private.set_updated_at();

create or replace function app_private.child_client_matches_habit()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.client_id is distinct from (select h.client_id from public.habits h where h.id = new.habit_id) then
    raise exception 'client_id must match habit client_id' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger habit_schedules_client_check before insert or update on public.habit_schedules
  for each row execute function app_private.child_client_matches_habit();
create trigger habit_completions_client_check before insert or update on public.habit_completions
  for each row execute function app_private.child_client_matches_habit();

-- Scheduled rest days remove workout commitments from that day's denominator.
create table public.rest_days (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid not null references public.profiles (id) on delete cascade,
  rest_date  date not null,
  reason     text check (char_length(reason) <= 200),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (client_id, rest_date)
);

-- ---------------------------------------------------------------------------
-- Check-ins
-- ---------------------------------------------------------------------------
create table public.daily_checkins (
  id                        uuid primary key default gen_random_uuid(),
  client_id                 uuid not null references public.profiles (id) on delete cascade,
  checkin_date              date not null,
  went_well                 text check (char_length(went_well) <= 2000),
  challenge                 text check (char_length(challenge) <= 2000),
  tomorrow_focus            text check (char_length(tomorrow_focus) <= 1000),
  notes                     text check (char_length(notes) <= 2000),
  mentor_checkin_requested  boolean not null default false,
  mentor_acknowledged_at    timestamptz,
  submitted_at              timestamptz not null default now(),
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  unique (client_id, checkin_date)
);
create index daily_checkins_client_date_idx on public.daily_checkins (client_id, checkin_date desc);
create trigger daily_checkins_updated_at before update on public.daily_checkins
  for each row execute function app_private.set_updated_at();

create or replace function app_private.guard_checkin_ack()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.mentor_acknowledged_at is distinct from old.mentor_acknowledged_at
     and not app_private.can_coach_client(old.client_id) then
    raise exception 'Only the mentor can acknowledge a check-in' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger daily_checkins_guard before update on public.daily_checkins
  for each row execute function app_private.guard_checkin_ack();

create table public.weekly_checkins (
  id                uuid primary key default gen_random_uuid(),
  client_id         uuid not null references public.profiles (id) on delete cascade,
  enrollment_id     uuid references public.program_enrollments (id) on delete set null,
  week_start        date not null,
  big_three         jsonb not null default '[]', -- weekly "Big Three" professional priorities
  wins              text check (char_length(wins) <= 4000),
  challenges        text check (char_length(challenges) <= 4000),
  next_week_focus   text check (char_length(next_week_focus) <= 2000),
  energy_level      smallint check (energy_level between 1 and 10),
  submitted_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (client_id, week_start)
);
create trigger weekly_checkins_updated_at before update on public.weekly_checkins
  for each row execute function app_private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Coaching sessions & notes
-- ---------------------------------------------------------------------------
create table public.coaching_sessions (
  id                    uuid primary key default gen_random_uuid(),
  client_id             uuid not null references public.profiles (id) on delete cascade,
  mentor_id             uuid not null references public.profiles (id) on delete restrict,
  appointment_id        uuid, -- FK added in 0004 (appointments)
  enrollment_id         uuid references public.program_enrollments (id) on delete set null,
  week_number           smallint,
  status                text not null default 'scheduled'
    check (status in ('scheduled','in_progress','completed','cancelled','no_show')),
  started_at            timestamptz,
  completed_at          timestamptz,
  logged_minutes        smallint check (logged_minutes between 0 and 600),
  summary_draft         text, -- private until approved
  summary_approved_at   timestamptz,
  summary_sent_at       timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index coaching_sessions_client_idx on public.coaching_sessions (client_id, created_at desc);
create trigger coaching_sessions_updated_at before update on public.coaching_sessions
  for each row execute function app_private.set_updated_at();

create table public.session_notes (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.profiles (id) on delete cascade,
  session_id  uuid references public.coaching_sessions (id) on delete set null,
  author_id   uuid references public.profiles (id) on delete set null,
  visibility  text not null check (visibility in ('private','client')),
  body        text not null check (char_length(body) between 1 and 20000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index session_notes_client_idx on public.session_notes (client_id, created_at desc);
create trigger session_notes_updated_at before update on public.session_notes
  for each row execute function app_private.set_updated_at();

-- Lessons / assignments / documents / videos / action items given to a client.
create table public.client_assignments (
  id             uuid primary key default gen_random_uuid(),
  client_id      uuid not null references public.profiles (id) on delete cascade,
  enrollment_id  uuid references public.program_enrollments (id) on delete set null,
  week_number    smallint,
  kind           text not null check (kind in ('lesson','assignment','document','video','action_item')),
  title          text not null check (char_length(title) <= 200),
  description    text check (char_length(description) <= 4000),
  resource_id    uuid, -- FK to educational_resources below
  due_date       date,
  completed_at   timestamptz,
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index client_assignments_client_idx on public.client_assignments (client_id, due_date);
create trigger client_assignments_updated_at before update on public.client_assignments
  for each row execute function app_private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Mentor operations
-- ---------------------------------------------------------------------------
create table public.mentor_tasks (
  id            uuid primary key default gen_random_uuid(),
  mentor_id     uuid not null references public.profiles (id) on delete cascade,
  client_id     uuid references public.profiles (id) on delete cascade,
  title         text not null check (char_length(title) between 2 and 200),
  notes         text check (char_length(notes) <= 2000),
  priority      text not null default 'medium' check (priority in ('high','medium','low')),
  show_in_priorities boolean not null default false, -- manual priority-queue entry
  due_date      date,
  completed_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index mentor_tasks_open_idx on public.mentor_tasks (mentor_id, due_date) where completed_at is null;
create trigger mentor_tasks_updated_at before update on public.mentor_tasks
  for each row execute function app_private.set_updated_at();

-- The priority queue is computed; only the mentor's decisions are stored here.
create table public.priority_actions (
  id              uuid primary key default gen_random_uuid(),
  mentor_id       uuid not null references public.profiles (id) on delete cascade,
  client_id       uuid not null references public.profiles (id) on delete cascade,
  priority_key    text not null check (char_length(priority_key) <= 200),
  status          text check (status in ('completed','snoozed')),
  snoozed_until   timestamptz,
  level_override  text check (level_override in ('high','medium','low')),
  updated_at      timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  unique (mentor_id, priority_key),
  check (status <> 'snoozed' or snoozed_until is not null)
);
create trigger priority_actions_updated_at before update on public.priority_actions
  for each row execute function app_private.set_updated_at();

create table public.mentor_availability (
  id              uuid primary key default gen_random_uuid(),
  mentor_id       uuid not null references public.profiles (id) on delete cascade,
  day_of_week     smallint not null check (day_of_week between 0 and 6),
  start_time      time not null,
  end_time        time not null,
  effective_from  date not null default current_date,
  effective_to    date,
  created_at      timestamptz not null default now(),
  check (end_time > start_time)
);
create index mentor_availability_idx on public.mentor_availability (mentor_id, day_of_week);

create table public.mentor_time_off (
  id         uuid primary key default gen_random_uuid(),
  mentor_id  uuid not null references public.profiles (id) on delete cascade,
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  reason     text check (char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

-- ---------------------------------------------------------------------------
-- Resources & notifications
-- ---------------------------------------------------------------------------
create table public.educational_resources (
  id            uuid primary key default gen_random_uuid(),
  title         text not null check (char_length(title) <= 200),
  description   text,
  kind          text not null check (kind in ('article','video','document','link')),
  pillar        text check (pillar in ('mind','body','purpose')),
  url           text check (url ~* '^https://'),
  storage_path  text,
  is_published  boolean not null default false,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger educational_resources_updated_at before update on public.educational_resources
  for each row execute function app_private.set_updated_at();
alter table public.client_assignments
  add constraint client_assignments_resource_fk foreign key (resource_id)
  references public.educational_resources (id) on delete set null;

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  kind        text not null check (char_length(kind) <= 64),
  title       text not null check (char_length(title) <= 200),
  body        text check (char_length(body) <= 1000),
  link        text check (link ~ '^/'),
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_unread_idx on public.notifications (user_id, created_at desc) where read_at is null;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.program_templates     enable row level security;
alter table public.program_weeks         enable row level security;
alter table public.coaching_programs     enable row level security;
alter table public.program_enrollments   enable row level security;
alter table public.enrollment_weeks      enable row level security;
alter table public.client_onboarding     enable row level security;
alter table public.client_assessments    enable row level security;
alter table public.goals                 enable row level security;
alter table public.goal_milestones       enable row level security;
alter table public.habits                enable row level security;
alter table public.habit_schedules       enable row level security;
alter table public.habit_completions     enable row level security;
alter table public.rest_days             enable row level security;
alter table public.daily_checkins        enable row level security;
alter table public.weekly_checkins       enable row level security;
alter table public.coaching_sessions     enable row level security;
alter table public.session_notes         enable row level security;
alter table public.client_assignments    enable row level security;
alter table public.mentor_tasks          enable row level security;
alter table public.priority_actions      enable row level security;
alter table public.mentor_availability   enable row level security;
alter table public.mentor_time_off       enable row level security;
alter table public.educational_resources enable row level security;
alter table public.notifications         enable row level security;

-- Shared catalog content: readable by signed-in users, written by staff.
create policy program_templates_read  on public.program_templates  for select to authenticated using (true);
create policy program_templates_write on public.program_templates  for all to authenticated
  using (app_private.is_staff()) with check (app_private.is_staff());
create policy program_weeks_read      on public.program_weeks      for select to authenticated using (true);
create policy program_weeks_write     on public.program_weeks      for all to authenticated
  using (app_private.is_staff()) with check (app_private.is_staff());
create policy coaching_programs_read  on public.coaching_programs  for select to authenticated using (true);
create policy coaching_programs_write on public.coaching_programs  for all to authenticated
  using (app_private.is_admin()) with check (app_private.is_admin());
create policy resources_read on public.educational_resources for select to authenticated
  using (is_published or app_private.is_staff());
create policy resources_write on public.educational_resources for all to authenticated
  using (app_private.is_staff()) with check (app_private.is_staff());

-- Client-scoped tables, pattern 1: client reads; coach reads + writes.
do $$
declare t text;
begin
  foreach t in array array[
    'program_enrollments','client_onboarding','habits','habit_schedules','client_assignments'
  ] loop
    execute format($f$create policy %1$s_select on public.%1$s for select to authenticated
      using (app_private.can_view_client(client_id))$f$, t);
    execute format($f$create policy %1$s_coach_write on public.%1$s for all to authenticated
      using (app_private.can_coach_client(client_id)) with check (app_private.can_coach_client(client_id))$f$, t);
  end loop;
end $$;

-- enrollment_weeks contains private mentor_notes → coaches only; clients get week content via a view.
create policy enrollment_weeks_coach on public.enrollment_weeks for all to authenticated
  using (app_private.can_coach_client(client_id)) with check (app_private.can_coach_client(client_id));
create view public.client_enrollment_weeks with (security_invoker = true) as
  select id, enrollment_id, client_id, week_number, title, focus_areas, content
  from public.enrollment_weeks;
-- Clients read their own weeks through a SECURITY DEFINER function rather than the base table.
create or replace function public.my_program_weeks()
returns setof public.client_enrollment_weeks language sql stable security definer set search_path = '' as $$
  select id, enrollment_id, client_id, week_number, title, focus_areas, content
  from public.enrollment_weeks where client_id = (select auth.uid()) order by week_number;
$$;
revoke all on function public.my_program_weeks() from public, anon;
grant execute on function public.my_program_weeks() to authenticated;

-- coaching_sessions hold unapproved summary drafts → coaches only. Clients see sessions via
-- appointments and approved summaries via client-visible session_notes.
create policy coaching_sessions_coach on public.coaching_sessions for all to authenticated
  using (app_private.can_coach_client(client_id)) with check (app_private.can_coach_client(client_id));

-- Client-scoped tables, pattern 2: client reads + writes own rows; coach reads + writes.
do $$
declare t text;
begin
  foreach t in array array[
    'client_assessments','goals','goal_milestones','habit_completions','rest_days',
    'daily_checkins','weekly_checkins'
  ] loop
    execute format($f$create policy %1$s_select on public.%1$s for select to authenticated
      using (app_private.can_view_client(client_id))$f$, t);
    execute format($f$create policy %1$s_insert on public.%1$s for insert to authenticated
      with check (app_private.can_view_client(client_id))$f$, t);
    execute format($f$create policy %1$s_update on public.%1$s for update to authenticated
      using (app_private.can_view_client(client_id)) with check (app_private.can_view_client(client_id))$f$, t);
    execute format($f$create policy %1$s_coach_delete on public.%1$s for delete to authenticated
      using (app_private.can_coach_client(client_id))$f$, t);
  end loop;
end $$;

-- Session notes: private notes are never visible to the client.
create policy session_notes_coach on public.session_notes for all to authenticated
  using (app_private.can_coach_client(client_id)) with check (app_private.can_coach_client(client_id));
create policy session_notes_client_read on public.session_notes for select to authenticated
  using (client_id = (select auth.uid()) and visibility = 'client');

-- Mentor-owned operational tables.
create policy mentor_tasks_own on public.mentor_tasks for all to authenticated
  using (mentor_id = (select auth.uid()) or app_private.is_admin())
  with check ((mentor_id = (select auth.uid()) and (client_id is null or app_private.can_coach_client(client_id)))
              or app_private.is_admin());
create policy priority_actions_own on public.priority_actions for all to authenticated
  using (mentor_id = (select auth.uid()) or app_private.is_admin())
  with check (mentor_id = (select auth.uid()) and app_private.can_coach_client(client_id));
create policy availability_read on public.mentor_availability for select to authenticated
  using (mentor_id = (select auth.uid()) or app_private.is_admin() or app_private.is_my_mentor(mentor_id));
create policy availability_write on public.mentor_availability for all to authenticated
  using (mentor_id = (select auth.uid()) or app_private.is_admin())
  with check (mentor_id = (select auth.uid()) or app_private.is_admin());
create policy time_off_own on public.mentor_time_off for all to authenticated
  using (mentor_id = (select auth.uid()) or app_private.is_admin())
  with check (mentor_id = (select auth.uid()) or app_private.is_admin());

create policy notifications_own_read on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_own_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- Inserts only via service role (automation engine).
