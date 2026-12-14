-- BUILT DAILY — 0003 Fitness, nutrition & lifestyle, physical progress
-- All body/weight data is optional. Clients can disable nutrition/weight features
-- (client_profiles flags). Not medical nutrition therapy.

create table public.exercises (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (char_length(name) between 2 and 120),
  category        text not null check (category in ('strength','cardio','mobility','core','conditioning','other')),
  equipment       text check (char_length(equipment) <= 80),
  instructions    text check (char_length(instructions) <= 4000),
  video_url       text check (video_url ~* '^https://'),
  is_custom       boolean not null default false,
  owner_client_id uuid references public.profiles (id) on delete cascade, -- client-specific custom exercise
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create trigger exercises_updated_at before update on public.exercises
  for each row execute function app_private.set_updated_at();

create table public.workout_templates (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(name) between 2 and 120),
  description  text,
  structure    jsonb not null default '[]', -- [{exercise_id, sets, reps, rest_seconds, notes}]
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger workout_templates_updated_at before update on public.workout_templates
  for each row execute function app_private.set_updated_at();

create table public.workout_plans (
  id           uuid primary key default gen_random_uuid(),
  client_id    uuid not null references public.profiles (id) on delete cascade,
  template_id  uuid references public.workout_templates (id) on delete set null,
  name         text not null,
  starts_on    date not null,
  ends_on      date,
  schedule     jsonb not null default '{}', -- { "1": template_id, "3": template_id, … } by weekday
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);
create index workout_plans_client_idx on public.workout_plans (client_id);
create trigger workout_plans_updated_at before update on public.workout_plans
  for each row execute function app_private.set_updated_at();

create table public.workout_sessions (
  id                uuid primary key default gen_random_uuid(),
  client_id         uuid not null references public.profiles (id) on delete cascade,
  plan_id           uuid references public.workout_plans (id) on delete set null,
  habit_id          uuid references public.habits (id) on delete set null,
  scheduled_date    date,
  performed_on      date not null,
  kind              text not null default 'strength' check (kind in ('strength','cardio','mobility','sport','other')),
  title             text check (char_length(title) <= 120),
  duration_minutes  smallint check (duration_minutes between 0 and 600),
  distance_km       numeric(7,2) check (distance_km >= 0),
  perceived_effort  smallint check (perceived_effort between 1 and 10),
  notes             text check (char_length(notes) <= 2000),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index workout_sessions_client_date_idx on public.workout_sessions (client_id, performed_on desc);
create trigger workout_sessions_updated_at before update on public.workout_sessions
  for each row execute function app_private.set_updated_at();

create table public.workout_exercise_logs (
  id                  uuid primary key default gen_random_uuid(),
  workout_session_id  uuid not null references public.workout_sessions (id) on delete cascade,
  client_id           uuid not null references public.profiles (id) on delete cascade,
  exercise_id         uuid references public.exercises (id) on delete set null,
  set_number          smallint not null check (set_number between 1 and 50),
  reps                smallint check (reps between 0 and 1000),
  weight              numeric(7,2) check (weight >= 0),
  weight_unit         text check (weight_unit in ('lb','kg')),
  duration_seconds    integer check (duration_seconds >= 0),
  rest_seconds        integer check (rest_seconds >= 0),
  is_personal_record  boolean not null default false,
  created_at          timestamptz not null default now()
);
create index workout_exercise_logs_session_idx on public.workout_exercise_logs (workout_session_id);
create index workout_exercise_logs_pr_idx on public.workout_exercise_logs (client_id, exercise_id) where is_personal_record;

create table public.nutrition_logs (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.profiles (id) on delete cascade,
  log_date    date not null,
  meal_label  text check (char_length(meal_label) <= 60),
  calories    integer check (calories between 0 and 20000),
  protein_g   numeric(6,1) check (protein_g >= 0),
  carbs_g     numeric(6,1) check (carbs_g >= 0),
  fat_g       numeric(6,1) check (fat_g >= 0),
  water_ml    integer check (water_ml between 0 and 20000),
  notes       text check (char_length(notes) <= 1000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index nutrition_logs_client_date_idx on public.nutrition_logs (client_id, log_date desc);
create trigger nutrition_logs_updated_at before update on public.nutrition_logs
  for each row execute function app_private.set_updated_at();

create table public.lifestyle_logs (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references public.profiles (id) on delete cascade,
  log_date      date not null,
  sleep_hours   numeric(4,1) check (sleep_hours between 0 and 24),
  energy_level  smallint check (energy_level between 1 and 10),
  steps         integer check (steps between 0 and 200000),
  water_ml      integer check (water_ml between 0 and 20000),
  notes         text check (char_length(notes) <= 1000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (client_id, log_date)
);
create trigger lifestyle_logs_updated_at before update on public.lifestyle_logs
  for each row execute function app_private.set_updated_at();

create table public.progress_measurements (
  id           uuid primary key default gen_random_uuid(),
  client_id    uuid not null references public.profiles (id) on delete cascade,
  measured_on  date not null,
  body_weight  numeric(6,2) check (body_weight > 0),
  weight_unit  text check (weight_unit in ('lb','kg')),
  waist        numeric(5,1) check (waist > 0),
  chest        numeric(5,1) check (chest > 0),
  hips         numeric(5,1) check (hips > 0),
  arm          numeric(5,1) check (arm > 0),
  thigh        numeric(5,1) check (thigh > 0),
  length_unit  text check (length_unit in ('in','cm')),
  notes        text check (char_length(notes) <= 1000),
  created_at   timestamptz not null default now()
);
create index progress_measurements_client_idx on public.progress_measurements (client_id, measured_on desc);

-- Photos live in the private `progress-photos` bucket under <client_id>/<uuid>.jpg.
-- Served only through short-lived signed URLs created server-side after an authz check.
create table public.progress_photos (
  id                 uuid primary key default gen_random_uuid(),
  client_id          uuid not null references public.profiles (id) on delete cascade,
  storage_path       text not null unique,
  taken_on           date not null,
  pose               text check (pose in ('front','side','back','other')),
  shared_with_mentor boolean not null default false,
  consent_record_id  uuid references public.consent_records (id) on delete set null,
  created_at         timestamptz not null default now(),
  check (storage_path like client_id::text || '/%')
);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.exercises              enable row level security;
alter table public.workout_templates      enable row level security;
alter table public.workout_plans          enable row level security;
alter table public.workout_sessions       enable row level security;
alter table public.workout_exercise_logs  enable row level security;
alter table public.nutrition_logs         enable row level security;
alter table public.lifestyle_logs         enable row level security;
alter table public.progress_measurements  enable row level security;
alter table public.progress_photos        enable row level security;

create policy exercises_read on public.exercises for select to authenticated
  using (owner_client_id is null or app_private.can_view_client(owner_client_id));
create policy exercises_write on public.exercises for all to authenticated
  using (app_private.is_staff() or owner_client_id = (select auth.uid()))
  with check (app_private.is_staff() or owner_client_id = (select auth.uid()));

create policy workout_templates_read on public.workout_templates for select to authenticated
  using (app_private.is_staff());
create policy workout_templates_write on public.workout_templates for all to authenticated
  using (app_private.is_staff()) with check (app_private.is_staff());

create policy workout_plans_select on public.workout_plans for select to authenticated
  using (app_private.can_view_client(client_id));
create policy workout_plans_coach on public.workout_plans for all to authenticated
  using (app_private.can_coach_client(client_id)) with check (app_private.can_coach_client(client_id));

-- Client logs: client full control of own rows; coach can read (and correct workouts).
do $$
declare t text;
begin
  foreach t in array array[
    'workout_sessions','workout_exercise_logs','nutrition_logs','lifestyle_logs','progress_measurements'
  ] loop
    execute format($f$create policy %1$s_select on public.%1$s for select to authenticated
      using (app_private.can_view_client(client_id))$f$, t);
    execute format($f$create policy %1$s_client_write on public.%1$s for all to authenticated
      using (client_id = (select auth.uid())) with check (client_id = (select auth.uid()))$f$, t);
  end loop;
end $$;
create policy workout_sessions_coach_write on public.workout_sessions for update to authenticated
  using (app_private.can_coach_client(client_id)) with check (app_private.can_coach_client(client_id));

-- Photos: owner always; mentor only when the client explicitly shared the photo.
create policy progress_photos_owner on public.progress_photos for all to authenticated
  using (client_id = (select auth.uid())) with check (client_id = (select auth.uid()));
create policy progress_photos_mentor_read on public.progress_photos for select to authenticated
  using (shared_with_mentor and app_private.can_coach_client(client_id));
