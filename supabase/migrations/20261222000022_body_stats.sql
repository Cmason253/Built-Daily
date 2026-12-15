-- BUILT DAILY — 0022 Body stats (age, height) and before/current progress photos
-- Starting weight and later weigh-ins live in progress_measurements (migration 3).
-- Photos live in progress_photos (migration 3) + the private `progress-photos` bucket (migration 7).
-- All of it is optional, self-reported, nonclinical coaching data (Consumer Health Data policy).

create table public.client_body_stats (
  client_id   uuid primary key references public.profiles (id) on delete cascade,
  birth_date  date check (birth_date between date '1900-01-01' and current_date),
  height_in   numeric(4,1) check (height_in between 36 and 96),
  updated_at  timestamptz not null default now()
);
create trigger client_body_stats_updated_at before update on public.client_body_stats
  for each row execute function app_private.set_updated_at();

alter table public.client_body_stats enable row level security;
-- The client owns their stats; their mentor (and the administrator) can read them.
create policy client_body_stats_select on public.client_body_stats for select to authenticated
  using (app_private.can_view_client(client_id));
create policy client_body_stats_client_write on public.client_body_stats for all to authenticated
  using (client_id = (select auth.uid())) with check (client_id = (select auth.uid()));

grant select, insert, update, delete on public.client_body_stats to authenticated;
grant all on public.client_body_stats to service_role;

-- Before/current photos: a "before" flag lets the client pick which photo is their starting point.
alter table public.progress_photos add column if not exists is_before boolean not null default false;
create index if not exists progress_photos_client_idx on public.progress_photos (client_id, taken_on desc);

-- Mentors can download a photo object only while the client has it shared with them.
do $$
begin
  if not exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    raise notice 'storage schema not present — skipping storage policy';
    return;
  end if;
  execute $p$create policy progress_photos_mentor_read_shared on storage.objects for select to authenticated
    using (bucket_id = 'progress-photos' and exists (
      select 1 from public.progress_photos p
      where p.storage_path = storage.objects.name
        and p.shared_with_mentor
        and app_private.can_coach_client(p.client_id)))$p$;
end $$;
