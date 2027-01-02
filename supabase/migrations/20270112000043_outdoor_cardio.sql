-- BUILT DAILY — 0043 Outdoor cardio
-- Adds outdoor cardio to the exercise library so a mentor can drop a walk, run, hike or ride onto
-- any day with "Add cardio". Data only, additive and idempotent: skips any name that already exists.
insert into public.exercises (name, category, equipment, instructions)
select v.name, v.category, v.equipment, v.instructions
from (values
  ('Outdoor walk', 'cardio', null, 'Walk outside at a brisk, steady pace: you can still talk, but you are breathing a little harder. Stand tall, swing your arms and take quick, easy steps. Hills count as a bonus.'),
  ('Outdoor run', 'cardio', null, 'Run outside at a pace you can hold while talking in short sentences. Keep your steps short and light, shoulders relaxed. Walk breaks are fine: keep moving for the full time.'),
  ('Hike', 'cardio', null, 'Walk a trail or hilly route. Shorten your steps on climbs, keep your chest up and use your arms. Go at a pace you can keep for the whole time.'),
  ('Bike ride', 'cardio', 'Bike', 'Ride outside at a steady, comfortable effort. Keep a smooth pedal stroke and relaxed upper body. Add a few harder efforts on hills if you feel good.')
) as v(name, category, equipment, instructions)
where not exists (
  select 1 from public.exercises e where e.owner_client_id is null and lower(e.name) = lower(v.name)
);
