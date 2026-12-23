-- BUILT DAILY — 0035 Clients move their own meal times
-- The mentor's meal_times stay the plan. A client can move a meal on their own timeline; their times are
-- kept apart (client_meal_times, one "HH:MM" or null per meal index) so the mentor sees what moved.
-- Additive. Clients can already update their own plan row (0032), and the guard trigger still stops them
-- changing anything the mentor owns, meal_times included; client_meal_times is the only new thing they
-- may write.

alter table public.nutrition_plans
  add column client_meal_times jsonb not null default '[]'
    check (jsonb_typeof(client_meal_times) = 'array' and jsonb_array_length(client_meal_times) <= 8);
