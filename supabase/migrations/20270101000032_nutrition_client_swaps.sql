-- BUILT DAILY — 0032 Clients swap foods in their own nutrition plan
-- Clients may swap a food for another the app shows them (same group, and the re-balanced day still
-- meets the mentor's calories and macros; the server action checks this). Client swaps are kept apart
-- from the mentor's so the mentor can see what the client changed.
-- Clients may update their own plan row, but a trigger lets them change only client_swaps and the
-- derived meals/allergens snapshot: never calories, macro targets, template, water goal or notes.

alter table public.nutrition_plans
  add column client_swaps jsonb not null default '{}' check (jsonb_typeof(client_swaps) = 'object');

create policy nutrition_plans_client_update on public.nutrition_plans for update to authenticated
  using (client_id = (select auth.uid())) with check (client_id = (select auth.uid()));

create or replace function app_private.guard_nutrition_plan_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not app_private.can_coach_client(old.client_id) then
    if new.template_key is distinct from old.template_key or new.name is distinct from old.name
      or new.calories is distinct from old.calories or new.protein_g is distinct from old.protein_g
      or new.carbs_g is distinct from old.carbs_g or new.fat_g is distinct from old.fat_g
      or new.water_glasses is distinct from old.water_glasses or new.notes is distinct from old.notes
      or new.swaps is distinct from old.swaps or new.created_by is distinct from old.created_by
      or new.client_id is distinct from old.client_id then
      raise exception 'Only the mentor can change plan targets' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger nutrition_plans_guard before update on public.nutrition_plans
  for each row execute function app_private.guard_nutrition_plan_update();
