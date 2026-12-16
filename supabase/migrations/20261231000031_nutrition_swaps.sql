-- BUILT DAILY — 0031 Food swaps on nutrition plans
-- The mentor can swap any food in a template for another from the same group (protein, carb, fat or
-- vegetable). Swaps are kept so editing the plan later starts from what the client has; the scaled
-- meals snapshot already contains the swapped foods. Additive only.

alter table public.nutrition_plans
  add column swaps jsonb not null default '{}' check (jsonb_typeof(swaps) = 'object');
