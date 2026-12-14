-- Program builder (Phase 2).
-- * The master template (program_templates / program_weeks) is edited by the super administrator only.
--   Mentors customise each client's own copy (enrollment_weeks), which they could already write.
-- * Week content is a JSON array of items (lessons, assignments, action items, videos, documents).
-- * Clients check off assignments/action items in week_item_completions (their own rows only).

drop policy program_templates_write on public.program_templates;
create policy program_templates_write on public.program_templates for all to authenticated
  using (app_private.is_admin()) with check (app_private.is_admin());
drop policy program_weeks_write on public.program_weeks;
create policy program_weeks_write on public.program_weeks for all to authenticated
  using (app_private.is_admin()) with check (app_private.is_admin());

alter table public.program_weeks
  add constraint program_weeks_content_array check (jsonb_typeof(content) = 'array' and jsonb_array_length(content) <= 20 and octet_length(content::text) <= 40000);
alter table public.enrollment_weeks
  add constraint enrollment_weeks_content_array check (jsonb_typeof(content) = 'array' and jsonb_array_length(content) <= 20 and octet_length(content::text) <= 40000),
  add constraint enrollment_weeks_title_len check (char_length(title) between 1 and 120),
  add constraint enrollment_weeks_notes_len check (char_length(mentor_notes) <= 4000);

-- enrollment_weeks.client_id must match its enrollment.
create or replace function app_private.enrollment_week_client_matches()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.program_enrollments e where e.id = new.enrollment_id and e.client_id = new.client_id) then
    raise exception 'client_id must match the enrollment' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger enrollment_weeks_client_matches before insert or update on public.enrollment_weeks
  for each row execute function app_private.enrollment_week_client_matches();

create table public.week_item_completions (
  id             uuid primary key default gen_random_uuid(),
  client_id      uuid not null references public.profiles (id) on delete cascade,
  enrollment_id  uuid not null references public.program_enrollments (id) on delete cascade,
  week_number    smallint not null check (week_number between 1 and 52),
  item_id        text not null check (item_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  completed_at   timestamptz not null default now(),
  unique (enrollment_id, item_id)
);
create index week_item_completions_client_idx on public.week_item_completions (client_id);
create trigger week_item_completions_client_matches before insert or update on public.week_item_completions
  for each row execute function app_private.enrollment_week_client_matches();
alter table public.week_item_completions enable row level security;

create policy week_item_completions_select on public.week_item_completions for select to authenticated
  using (app_private.can_view_client(client_id));
create policy week_item_completions_insert on public.week_item_completions for insert to authenticated
  with check (app_private.can_view_client(client_id));
create policy week_item_completions_delete on public.week_item_completions for delete to authenticated
  using (app_private.can_view_client(client_id));
