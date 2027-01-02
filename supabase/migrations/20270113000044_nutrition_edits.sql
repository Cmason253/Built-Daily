-- BUILT DAILY — 0044 Hand edits on nutrition plans
-- The mentor can set a food's amount by hand or remove a line; the planner re-balances the rest.
-- Stored by slot ({"0.1": {"food": "eggs", "amount": 3}} or {"removed": true}). Additive; existing
-- plans get {} and are unchanged. Clients can't change it: the client-update guard covers it too.

alter table public.nutrition_plans
  add column edits jsonb not null default '{}' check (jsonb_typeof(edits) = 'object');

create or replace function app_private.guard_nutrition_plan_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not app_private.can_coach_client(old.client_id) then
    if new.template_key is distinct from old.template_key or new.name is distinct from old.name
      or new.calories is distinct from old.calories or new.protein_g is distinct from old.protein_g
      or new.carbs_g is distinct from old.carbs_g or new.fat_g is distinct from old.fat_g
      or new.water_glasses is distinct from old.water_glasses or new.notes is distinct from old.notes
      or new.swaps is distinct from old.swaps or new.created_by is distinct from old.created_by
      or new.meal_times is distinct from old.meal_times or new.edits is distinct from old.edits
      or new.client_id is distinct from old.client_id then
      raise exception 'Only the mentor can change plan targets' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
