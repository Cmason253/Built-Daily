-- BUILT DAILY — 0034 Meal check-offs
-- A client can tick a meal from their nutrition plan as eaten for a day. Optional: meals aren't
-- commitments and don't count toward Daily Execution. One row per client, day and meal index; no
-- free text. The client writes their own for recent days; they and their coach read them.

create table public.nutrition_meal_checks (
  client_id   uuid not null references public.profiles (id) on delete cascade,
  check_date  date not null,
  meal_index  smallint not null check (meal_index between 0 and 7),
  created_at  timestamptz not null default now(),
  primary key (client_id, check_date, meal_index)
);
create index nutrition_meal_checks_date_idx on public.nutrition_meal_checks (client_id, check_date desc);
alter table public.nutrition_meal_checks enable row level security;

create policy nutrition_meal_checks_select on public.nutrition_meal_checks for select to authenticated
  using (app_private.can_view_client(client_id));
create policy nutrition_meal_checks_insert on public.nutrition_meal_checks for insert to authenticated
  with check (client_id = (select auth.uid()) and check_date between current_date - 2 and current_date + 1);
create policy nutrition_meal_checks_delete on public.nutrition_meal_checks for delete to authenticated
  using (client_id = (select auth.uid()) and check_date between current_date - 2 and current_date + 1);
