-- BUILT DAILY — 0045 Personal to-dos
-- A client can add their own to-dos to their day: a short title, an optional time, and either one
-- date or weekdays it repeats on. They're the client's, not commitments: they never count toward
-- Daily Execution. The client writes and ticks their own; they and their coach read them; the coach
-- can remove one when making it a commitment.

create table public.client_todos (
  id             uuid primary key default gen_random_uuid(),
  client_id      uuid not null references public.profiles (id) on delete cascade,
  title          text not null check (char_length(btrim(title)) between 1 and 120),
  scheduled_time text check (scheduled_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  one_time_date  date,
  days_of_week   smallint[] not null default '{}' check (days_of_week <@ array[0,1,2,3,4,5,6]::smallint[]),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  -- Exactly one of: a single date, or at least one weekday.
  check ((one_time_date is not null) <> (cardinality(days_of_week) > 0))
);
create index client_todos_client_idx on public.client_todos (client_id);
create trigger client_todos_updated_at before update on public.client_todos
  for each row execute function app_private.set_updated_at();
alter table public.client_todos enable row level security;

create policy client_todos_select on public.client_todos for select to authenticated
  using (app_private.can_view_client(client_id));
create policy client_todos_insert on public.client_todos for insert to authenticated
  with check (client_id = (select auth.uid()));
create policy client_todos_update on public.client_todos for update to authenticated
  using (client_id = (select auth.uid())) with check (client_id = (select auth.uid()));
-- The coach may delete one only to turn it into a real commitment (the app does both in one action).
create policy client_todos_delete on public.client_todos for delete to authenticated
  using (client_id = (select auth.uid()) or app_private.can_coach_client(client_id));

create table public.client_todo_checks (
  todo_id    uuid not null references public.client_todos (id) on delete cascade,
  client_id  uuid not null references public.profiles (id) on delete cascade,
  check_date date not null,
  created_at timestamptz not null default now(),
  primary key (todo_id, check_date)
);
create index client_todo_checks_client_idx on public.client_todo_checks (client_id, check_date desc);
alter table public.client_todo_checks enable row level security;

create policy client_todo_checks_select on public.client_todo_checks for select to authenticated
  using (app_private.can_view_client(client_id));
create policy client_todo_checks_insert on public.client_todo_checks for insert to authenticated
  with check (
    client_id = (select auth.uid())
    and check_date between current_date - 2 and current_date + 1
    and exists (select 1 from public.client_todos t where t.id = todo_id and t.client_id = (select auth.uid()))
  );
create policy client_todo_checks_delete on public.client_todo_checks for delete to authenticated
  using (client_id = (select auth.uid()) and check_date between current_date - 2 and current_date + 1);
