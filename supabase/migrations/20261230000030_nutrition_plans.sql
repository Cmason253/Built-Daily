-- BUILT DAILY — 0030 Nutrition plans and daily nutrition check-ins
-- A mentor enters a calorie target and picks a pre-made template (templates and food values live in
-- code: src/lib/domain/nutrition.ts). The scaled day of meals is stored as a snapshot, so later changes
-- to templates never change a client's assigned plan. One current plan per client.
-- Clients log a 15-second daily check-in: how closely they followed the plan, protein, water, produce.
-- No free text is stored in check-ins.

create table public.nutrition_plans (
  client_id     uuid primary key references public.profiles (id) on delete cascade,
  template_key  text not null check (char_length(template_key) between 2 and 40),
  name          text not null check (char_length(name) between 2 and 80),
  calories      integer not null check (calories between 1200 and 5000),
  protein_g     integer not null check (protein_g between 0 and 700),
  carbs_g       integer not null check (carbs_g between 0 and 900),
  fat_g         integer not null check (fat_g between 0 and 400),
  water_glasses smallint not null default 8 check (water_glasses between 4 and 20),
  meals         jsonb not null check (jsonb_typeof(meals) = 'array' and jsonb_array_length(meals) between 1 and 8),
  allergens     text[] not null default '{}',
  notes         text check (notes is null or char_length(notes) <= 1000),
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger nutrition_plans_updated_at before update on public.nutrition_plans
  for each row execute function app_private.set_updated_at();
alter table public.nutrition_plans enable row level security;

-- The client reads their own plan; their coach (assigned mentor or admin) writes it.
create policy nutrition_plans_select on public.nutrition_plans for select to authenticated
  using (app_private.can_view_client(client_id));
create policy nutrition_plans_insert on public.nutrition_plans for insert to authenticated
  with check (app_private.can_coach_client(client_id));
create policy nutrition_plans_update on public.nutrition_plans for update to authenticated
  using (app_private.can_coach_client(client_id)) with check (app_private.can_coach_client(client_id));
create policy nutrition_plans_delete on public.nutrition_plans for delete to authenticated
  using (app_private.can_coach_client(client_id));

create table public.nutrition_checkins (
  client_id     uuid not null references public.profiles (id) on delete cascade,
  checkin_date  date not null,
  plan_rating   smallint not null check (plan_rating between 1 and 5),
  protein_hit   boolean not null,
  water_glasses smallint not null check (water_glasses between 0 and 30),
  produce       boolean not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (client_id, checkin_date)
);
create index nutrition_checkins_date_idx on public.nutrition_checkins (client_id, checkin_date desc);
create trigger nutrition_checkins_updated_at before update on public.nutrition_checkins
  for each row execute function app_private.set_updated_at();
alter table public.nutrition_checkins enable row level security;

-- The client writes their own check-ins for recent days only; their coach reads them.
create policy nutrition_checkins_select on public.nutrition_checkins for select to authenticated
  using (app_private.can_view_client(client_id));
create policy nutrition_checkins_insert on public.nutrition_checkins for insert to authenticated
  with check (client_id = (select auth.uid()) and checkin_date between current_date - 2 and current_date + 1);
create policy nutrition_checkins_update on public.nutrition_checkins for update to authenticated
  using (client_id = (select auth.uid()))
  with check (client_id = (select auth.uid()) and checkin_date between current_date - 2 and current_date + 1);
create policy nutrition_checkins_delete on public.nutrition_checkins for delete to authenticated
  using (client_id = (select auth.uid()));
