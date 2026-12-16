-- Migration 25: starter exercise library for the workout designer.
-- Data only (no schema change): global exercises (owner_client_id null) that every mentor can build
-- workouts from. Re-runnable: skips any name that already exists in the global library.

insert into public.exercises (name, category, equipment)
select v.name, v.category, v.equipment
from (values
  ('Back squat', 'strength', 'Barbell'),
  ('Goblet squat', 'strength', 'Dumbbell'),
  ('Front squat', 'strength', 'Barbell'),
  ('Deadlift', 'strength', 'Barbell'),
  ('Romanian deadlift', 'strength', 'Barbell'),
  ('Trap bar deadlift', 'strength', 'Trap bar'),
  ('Walking lunge', 'strength', 'Dumbbells'),
  ('Bulgarian split squat', 'strength', 'Dumbbells'),
  ('Leg press', 'strength', 'Machine'),
  ('Hip thrust', 'strength', 'Barbell'),
  ('Bench press', 'strength', 'Barbell'),
  ('Incline dumbbell press', 'strength', 'Dumbbells'),
  ('Push-up', 'strength', 'Bodyweight'),
  ('Overhead press', 'strength', 'Barbell'),
  ('Seated dumbbell shoulder press', 'strength', 'Dumbbells'),
  ('Pull-up', 'strength', 'Bodyweight'),
  ('Lat pulldown', 'strength', 'Cable'),
  ('Barbell row', 'strength', 'Barbell'),
  ('One-arm dumbbell row', 'strength', 'Dumbbell'),
  ('Seated cable row', 'strength', 'Cable'),
  ('Face pull', 'strength', 'Cable'),
  ('Dumbbell curl', 'strength', 'Dumbbells'),
  ('Triceps pushdown', 'strength', 'Cable'),
  ('Farmer carry', 'conditioning', 'Dumbbells'),
  ('Plank', 'core', 'Bodyweight'),
  ('Dead bug', 'core', 'Bodyweight'),
  ('Pallof press', 'core', 'Cable'),
  ('Hanging knee raise', 'core', 'Bodyweight'),
  ('Kettlebell swing', 'conditioning', 'Kettlebell'),
  ('Rower intervals', 'conditioning', 'Rower'),
  ('Assault bike intervals', 'conditioning', 'Air bike'),
  ('Incline walk', 'cardio', 'Treadmill'),
  ('Easy run', 'cardio', null),
  ('Zone 2 bike', 'cardio', 'Bike'),
  ('Hip flexor stretch', 'mobility', null),
  ('World''s greatest stretch', 'mobility', null),
  ('Thoracic rotation', 'mobility', null)
) as v(name, category, equipment)
where not exists (
  select 1 from public.exercises e where e.owner_client_id is null and lower(e.name) = lower(v.name)
);
