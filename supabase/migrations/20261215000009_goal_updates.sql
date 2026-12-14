-- Goal progress updates and mentor feedback (append-only log per goal).
create table public.goal_updates (
  id            uuid primary key default gen_random_uuid(),
  goal_id       uuid not null references public.goals (id) on delete cascade,
  client_id     uuid not null references public.profiles (id) on delete cascade,
  author_id     uuid references public.profiles (id) on delete set null,
  kind          text not null check (kind in ('progress','feedback')),
  body          text not null check (char_length(body) between 1 and 2000),
  progress_pct  smallint check (progress_pct between 0 and 100),
  created_at    timestamptz not null default now()
);
create index goal_updates_goal_idx on public.goal_updates (goal_id, created_at);
create index goal_updates_client_idx on public.goal_updates (client_id);

-- client_id must match the goal's client.
create or replace function app_private.goal_updates_check()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.client_id is distinct from (select g.client_id from public.goals g where g.id = new.goal_id) then
    raise exception 'client_id must match goal client_id';
  end if;
  return new;
end $$;
create trigger goal_updates_client_check before insert or update on public.goal_updates
  for each row execute function app_private.goal_updates_check();

alter table public.goal_updates enable row level security;

create policy goal_updates_select on public.goal_updates for select to authenticated
  using (app_private.can_view_client(client_id));
-- Authors write as themselves. Clients post progress only; feedback is the coach's.
create policy goal_updates_insert on public.goal_updates for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (
      app_private.can_coach_client(client_id)
      or (client_id = (select auth.uid()) and kind = 'progress')
    )
  );
create policy goal_updates_coach_delete on public.goal_updates for delete to authenticated
  using (app_private.can_coach_client(client_id));
