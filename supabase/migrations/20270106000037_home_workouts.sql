-- BUILT DAILY — 0037 At-home workouts
-- Adds 13 no-equipment exercises (each with written steps; the app draws an animated demo) and five
-- ready-made at-home workout templates built from them. Data only, additive and idempotent: skips any
-- exercise or template name that already exists.

insert into public.exercises (name, category, equipment, instructions)
select v.name, v.category, v.equipment, v.instructions
from (values
  ('Bodyweight squat', 'strength', 'Bodyweight', 'Stand with feet shoulder-width apart and arms out in front. Sit your hips back and down like there''s a chair behind you, keeping your heels down and chest up. Stand all the way up and squeeze your glutes.'),
  ('Reverse lunge', 'strength', 'Bodyweight', 'Stand tall, hands on your hips. Step one foot back and lower until your back knee is just above the floor and your front knee is over your ankle. Push through the front heel to return. Alternate legs.'),
  ('Glute bridge', 'strength', 'Bodyweight', 'Lie on your back with knees bent and feet flat, arms by your sides. Drive through your heels to lift your hips until your body is straight from knees to shoulders. Squeeze your glutes, then lower slowly.'),
  ('Jumping jacks', 'cardio', 'Bodyweight', 'Stand with feet together and arms at your sides. Jump your feet out wide while raising your arms overhead, then jump back to the start. Land softly and keep a steady pace.'),
  ('Mountain climbers', 'conditioning', 'Bodyweight', 'Start in a high plank with hands under your shoulders. Drive one knee toward your chest, then quickly switch legs, like running in place. Keep your hips low and your core tight.'),
  ('Superman', 'core', 'Bodyweight', 'Lie face down with arms reaching forward. Lift your arms, chest and legs a few inches off the floor, hold for a second, then lower slowly. Keep your neck long and look at the floor.'),
  ('Pike push-up', 'strength', 'Bodyweight', 'Start in a push-up position, then walk your feet in and lift your hips high so your body makes an upside-down V. Bend your elbows to lower the top of your head toward the floor, then press back up. Works your shoulders.'),
  ('Wall sit', 'strength', 'Bodyweight', 'Lean your back flat against a wall and slide down until your knees are bent to about 90 degrees, knees over your ankles. Hold the position and breathe. Stand up by pressing back up the wall.'),
  ('Bird dog', 'core', 'Bodyweight', 'Start on hands and knees, hands under shoulders and knees under hips. Reach one arm forward and the opposite leg straight back until both are level with your body. Hold for a second, return, and switch sides.'),
  ('Calf raise', 'strength', 'Bodyweight', 'Stand tall with feet hip-width apart, holding a wall for balance if needed. Rise up onto the balls of your feet as high as you can, pause, then lower slowly. Stand on a step to make it harder.'),
  ('Chair dip', 'strength', 'Chair', 'Sit on the edge of a sturdy chair, hands gripping the edge beside your hips. Slide your hips forward off the seat, bend your elbows straight back to lower, then press up until your arms are straight. Bend your knees to make it easier.'),
  ('Knee push-up', 'strength', 'Bodyweight', 'Start on your hands and knees, then walk your hands forward so your body is straight from knees to head. Lower your chest toward the floor, then push back up. Move to full push-ups when you can do 15 with good form.'),
  ('High knees', 'cardio', 'Bodyweight', 'Run in place, driving each knee up to hip height while pumping your arms. Stay on the balls of your feet and keep your chest tall.')
) as v(name, category, equipment, instructions)
where not exists (
  select 1 from public.exercises e where e.owner_client_id is null and lower(e.name) = lower(v.name)
);

with t(name, description) as (values
  ('Home: Beginner Full Body', 'No equipment. A gentle start for the first few weeks: about 25 minutes.'),
  ('Home: Full Body', 'No equipment. Legs, push, core and a cardio finisher: about 30 minutes.'),
  ('Home: Lower Body', 'No equipment. Squats, lunges and glutes: about 30 minutes.'),
  ('Home: Upper Body & Core', 'Just a chair. Push, shoulders, triceps and core: about 30 minutes.'),
  ('Home: 20-Minute HIIT', 'No equipment. Work hard for the time shown, rest 20 seconds, go again.')
), i(template, ord, exercise, sets, reps, rest) as (values
  ('Home: Beginner Full Body', 1, 'Bodyweight squat', 3, '10', 60),
  ('Home: Beginner Full Body', 2, 'Knee push-up', 3, '8', 60),
  ('Home: Beginner Full Body', 3, 'Glute bridge', 3, '12', 60),
  ('Home: Beginner Full Body', 4, 'Bird dog', 3, '8 each side', 45),
  ('Home: Beginner Full Body', 5, 'Wall sit', 3, '20s', 45),
  ('Home: Beginner Full Body', 6, 'Calf raise', 2, '15', 45),
  ('Home: Full Body', 1, 'Bodyweight squat', 3, '15', 60),
  ('Home: Full Body', 2, 'Push-up', 3, 'AMRAP', 60),
  ('Home: Full Body', 3, 'Reverse lunge', 3, '10 each leg', 60),
  ('Home: Full Body', 4, 'Glute bridge', 3, '15', 60),
  ('Home: Full Body', 5, 'Plank', 3, '30s', 45),
  ('Home: Full Body', 6, 'Mountain climbers', 3, '30s', 45),
  ('Home: Lower Body', 1, 'Bodyweight squat', 4, '15', 60),
  ('Home: Lower Body', 2, 'Reverse lunge', 3, '12 each leg', 60),
  ('Home: Lower Body', 3, 'Glute bridge', 3, '20', 60),
  ('Home: Lower Body', 4, 'Wall sit', 3, '45s', 60),
  ('Home: Lower Body', 5, 'Calf raise', 3, '20', 45),
  ('Home: Upper Body & Core', 1, 'Push-up', 4, 'AMRAP', 75),
  ('Home: Upper Body & Core', 2, 'Pike push-up', 3, '8', 75),
  ('Home: Upper Body & Core', 3, 'Chair dip', 3, '12', 60),
  ('Home: Upper Body & Core', 4, 'Superman', 3, '12', 45),
  ('Home: Upper Body & Core', 5, 'Dead bug', 3, '10 each side', 45),
  ('Home: Upper Body & Core', 6, 'Plank', 3, '45s', 45),
  ('Home: 20-Minute HIIT', 1, 'Jumping jacks', 4, '40s', 20),
  ('Home: 20-Minute HIIT', 2, 'Mountain climbers', 4, '30s', 20),
  ('Home: 20-Minute HIIT', 3, 'Bodyweight squat', 4, '20', 20),
  ('Home: 20-Minute HIIT', 4, 'High knees', 4, '30s', 20),
  ('Home: 20-Minute HIIT', 5, 'Push-up', 4, '10', 20)
)
insert into public.workout_templates (name, description, structure)
select t.name, t.description, (
  select jsonb_agg(jsonb_build_object('exerciseId', e.id, 'name', e.name, 'sets', i.sets, 'reps', i.reps, 'restSeconds', i.rest, 'notes', null) order by i.ord)
  from i join public.exercises e on e.owner_client_id is null and lower(e.name) = lower(i.exercise)
  where i.template = t.name
)
from t
where not exists (select 1 from public.workout_templates w where lower(w.name) = lower(t.name));
