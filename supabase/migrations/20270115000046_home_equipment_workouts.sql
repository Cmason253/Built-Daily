-- BUILT DAILY — 0046 At-home equipment and ab workouts
-- Adds 27 exercises for home training: 12 resistance-band moves (6 using a door anchor), 7 dumbbell moves
-- and 8 ab exercises, each with written steps (the app draws an animated demo), plus eight ready-made
-- home workouts built from them. Data only, additive and idempotent: skips any name that already exists.

insert into public.exercises (name, category, equipment, instructions)
select v.name, v.category, v.equipment, v.instructions
from (values
  ('Door-anchored band row', 'strength', 'Resistance band + door anchor', 'Close a door anchor in the door at chest height and loop the band through it. Hold a handle in each hand, step back until the band is tight, soft knees. Pull your hands to your ribs with your elbows close to your body, squeeze your shoulder blades together, then let your arms straighten slowly.'),
  ('Door-anchored band chest press', 'strength', 'Resistance band + door anchor', 'Anchor the band at chest height and face away from the door in a staggered stance. Start with your hands at your chest, elbows back. Press your hands straight out in front until your arms are straight, then control the band back to your chest.'),
  ('Door-anchored band chest fly', 'strength', 'Resistance band + door anchor', 'Anchor the band at shoulder height and face away from the door, staggered stance, arms out wide with soft elbows. Bring your hands together in front of your chest in a wide hugging arc, squeeze, then open slowly until you feel a stretch across your chest.'),
  ('Door-anchored band triceps pushdown', 'strength', 'Resistance band + door anchor', 'Anchor the band at the top of the door and face it. Hold the band with your elbows pinned at your sides and forearms up. Push down until your arms are straight, pause, then let your forearms come back up with control. Only your forearms move.'),
  ('Door-anchored band lat pulldown', 'strength', 'Resistance band + door anchor', 'Anchor the band at the top of the door. Kneel facing the door, arms reaching up to the band. Pull your hands down to your upper chest, driving your elbows down toward your ribs, then return slowly until your arms are straight.'),
  ('Door-anchored band face pull', 'strength', 'Resistance band + door anchor', 'Anchor the band at face height and face the door. Pull the band toward your eyes with your elbows high and wide, finishing with your hands beside your ears. Squeeze your upper back, then return slowly.'),
  ('Band biceps curl', 'strength', 'Resistance band', 'Stand on the middle of the band, feet hip-width, a handle in each hand. Keep your elbows pinned at your sides and curl your hands up toward your shoulders. Lower slowly against the band.'),
  ('Band overhead press', 'strength', 'Resistance band', 'Stand on the middle of the band with the handles at your shoulders. Brace your core and press straight up overhead until your arms are straight. Lower back to your shoulders with control; don''t lean back.'),
  ('Band squat', 'strength', 'Resistance band', 'Stand on the band, feet shoulder-width, with the handles at your shoulders. Sit your hips back and down with your chest up, then drive up through your heels against the band.'),
  ('Band Romanian deadlift', 'strength', 'Resistance band', 'Stand on the band, hands holding it in front of your thighs. With soft knees and a flat back, push your hips back until you feel a stretch in your hamstrings. Squeeze your glutes to stand tall.'),
  ('Band pull-apart', 'strength', 'Resistance band', 'Hold a band in front of you at shoulder height, hands shoulder-width apart, arms straight. Pull the band apart until it touches your chest, squeezing your shoulder blades together, then return slowly.'),
  ('Band lateral raise', 'strength', 'Resistance band', 'Stand on the band with a handle in each hand at your sides. With a slight bend in your elbows, raise your arms out to the sides to shoulder height, then lower slowly.'),
  ('Dumbbell floor press', 'strength', 'Dumbbells', 'Lie on the floor with your knees bent, a dumbbell in each hand over your chest. Lower until your upper arms touch the floor, then press straight up until your arms are straight.'),
  ('Dumbbell Romanian deadlift', 'strength', 'Dumbbells', 'Hold the weights in front of your thighs, soft knees. Push your hips back and slide the weights down your legs with a flat back until you feel a stretch in your hamstrings. Squeeze your glutes to stand.'),
  ('Dumbbell bent-over row', 'strength', 'Dumbbells', 'Hinge forward with a flat back, weights hanging under your shoulders. Pull the weights toward your hips, squeezing your shoulder blades together, then lower with control.'),
  ('Standing dumbbell shoulder press', 'strength', 'Dumbbells', 'Stand tall with the weights at shoulder height, palms forward. Brace your core and press straight up overhead, then lower back to your shoulders. Don''t lean back.'),
  ('Dumbbell thruster', 'conditioning', 'Dumbbells', 'Hold the weights at your shoulders and squat down. Drive up hard and use that momentum to press the weights overhead. Lower them to your shoulders as you go into the next squat.'),
  ('Dumbbell skull crusher', 'strength', 'Dumbbells', 'Lie on the floor or a bench, arms straight up over your chest. Bend only at the elbows to lower the weights beside your head, then straighten your arms back up. Elbows keep pointing at the ceiling.'),
  ('Dumbbell renegade row', 'strength', 'Dumbbells', 'Start in a high plank with your hands on the dumbbells and your feet wide. Row one weight to your hip without twisting your hips, set it down, and switch sides.'),
  ('Crunch', 'core', 'Bodyweight', 'Lie on your back with your knees bent and feet flat, arms reaching toward your knees. Curl your shoulders off the floor while your lower back stays down. Breathe out on the way up and lower slowly.'),
  ('Bicycle crunch', 'core', 'Bodyweight', 'Lie on your back, shoulders lifted, hands lightly behind your head. Bring one knee in while turning the opposite elbow toward it and straightening the other leg. Switch sides in a slow pedalling motion.'),
  ('Russian twist', 'core', 'Bodyweight', 'Sit leaning back with your knees bent, feet on the floor or lifted. Rotate your chest to bring your hands beside one hip, then the other. Hold a dumbbell to make it harder.'),
  ('Lying leg raise', 'core', 'Bodyweight', 'Lie flat with your hands by your sides or under your hips. Keep your legs straight and lift them until they point at the ceiling, then lower slowly without arching your lower back.'),
  ('Side plank', 'core', 'Bodyweight', 'Lie on your side with your elbow under your shoulder and your feet stacked. Lift your hips so your body is in a straight line from head to feet. Hold, then switch sides. Bend your knees to make it easier.'),
  ('Flutter kicks', 'core', 'Bodyweight', 'Lie on your back with your legs straight and just off the floor, lower back pressed down. Kick your legs up and down in small, quick movements.'),
  ('Reverse crunch', 'core', 'Bodyweight', 'Lie on your back with your knees bent at 90 degrees over your hips. Curl your knees toward your chest so your hips lift off the floor, then lower slowly. No swinging.'),
  ('Hollow hold', 'core', 'Bodyweight', 'Lie on your back, press your lower back into the floor, then lift your shoulders and legs a few inches with your arms reaching overhead. Hold the shape and breathe.')
) as v(name, category, equipment, instructions)
where not exists (
  select 1 from public.exercises e where e.owner_client_id is null and lower(e.name) = lower(v.name)
);

with t(name, description) as (values
  ('Home: Dumbbell Full Body', 'Just dumbbells. Squat, push, pull, hinge and core: about 40 minutes.'),
  ('Home: Dumbbell Upper Body', 'Just dumbbells. Chest, back, shoulders and arms: about 40 minutes.'),
  ('Home: Dumbbell Lower Body', 'Dumbbells and a chair. Squats, lunges and hinges: about 40 minutes.'),
  ('Home: Band Upper Body (door anchor)', 'A resistance band and a door anchor. Rows, presses, flies and arms: about 35 minutes.'),
  ('Home: Band Full Body', 'Just a resistance band (and a door anchor). Legs, push and pull: about 30 minutes.'),
  ('Home: Dumbbell & Band Total Body', 'Dumbbells plus a band with a door anchor: about 35 minutes.'),
  ('Home: Abs & Core', 'No equipment. Abs, obliques and core strength: about 20 minutes.'),
  ('Home: 10-Minute Abs', 'No equipment. Move straight through, rest 20 seconds between rounds.')
), i(template, ord, exercise, sets, reps, rest) as (values
  ('Home: Dumbbell Full Body', 1, 'Goblet squat', 3, '12', 75),
  ('Home: Dumbbell Full Body', 2, 'Dumbbell floor press', 3, '10', 75),
  ('Home: Dumbbell Full Body', 3, 'Dumbbell bent-over row', 3, '10', 75),
  ('Home: Dumbbell Full Body', 4, 'Dumbbell Romanian deadlift', 3, '10', 75),
  ('Home: Dumbbell Full Body', 5, 'Standing dumbbell shoulder press', 3, '10', 60),
  ('Home: Dumbbell Full Body', 6, 'Plank', 3, '30s', 45),
  ('Home: Dumbbell Upper Body', 1, 'Dumbbell floor press', 4, '10', 75),
  ('Home: Dumbbell Upper Body', 2, 'One-arm dumbbell row', 3, '10 each arm', 60),
  ('Home: Dumbbell Upper Body', 3, 'Standing dumbbell shoulder press', 3, '10', 60),
  ('Home: Dumbbell Upper Body', 4, 'Dumbbell lateral raise', 3, '12', 45),
  ('Home: Dumbbell Upper Body', 5, 'Dumbbell curl', 3, '12', 45),
  ('Home: Dumbbell Upper Body', 6, 'Dumbbell skull crusher', 3, '12', 45),
  ('Home: Dumbbell Lower Body', 1, 'Goblet squat', 4, '12', 75),
  ('Home: Dumbbell Lower Body', 2, 'Dumbbell Romanian deadlift', 3, '10', 75),
  ('Home: Dumbbell Lower Body', 3, 'Walking lunge', 3, '10 each leg', 60),
  ('Home: Dumbbell Lower Body', 4, 'Bulgarian split squat', 3, '8 each leg', 60),
  ('Home: Dumbbell Lower Body', 5, 'Glute bridge', 3, '15', 45),
  ('Home: Dumbbell Lower Body', 6, 'Calf raise', 3, '20', 45),
  ('Home: Band Upper Body (door anchor)', 1, 'Door-anchored band row', 4, '12', 60),
  ('Home: Band Upper Body (door anchor)', 2, 'Door-anchored band chest press', 3, '12', 60),
  ('Home: Band Upper Body (door anchor)', 3, 'Door-anchored band chest fly', 3, '12', 60),
  ('Home: Band Upper Body (door anchor)', 4, 'Door-anchored band lat pulldown', 3, '12', 60),
  ('Home: Band Upper Body (door anchor)', 5, 'Door-anchored band face pull', 3, '15', 45),
  ('Home: Band Upper Body (door anchor)', 6, 'Door-anchored band triceps pushdown', 3, '15', 45),
  ('Home: Band Upper Body (door anchor)', 7, 'Band biceps curl', 3, '15', 45),
  ('Home: Band Full Body', 1, 'Band squat', 3, '15', 60),
  ('Home: Band Full Body', 2, 'Band Romanian deadlift', 3, '12', 60),
  ('Home: Band Full Body', 3, 'Door-anchored band chest press', 3, '12', 60),
  ('Home: Band Full Body', 4, 'Door-anchored band row', 3, '12', 60),
  ('Home: Band Full Body', 5, 'Band overhead press', 3, '12', 45),
  ('Home: Band Full Body', 6, 'Band pull-apart', 3, '15', 45),
  ('Home: Dumbbell & Band Total Body', 1, 'Dumbbell thruster', 3, '10', 75),
  ('Home: Dumbbell & Band Total Body', 2, 'Door-anchored band row', 3, '12', 60),
  ('Home: Dumbbell & Band Total Body', 3, 'Dumbbell renegade row', 3, '8 each arm', 60),
  ('Home: Dumbbell & Band Total Body', 4, 'Door-anchored band chest fly', 3, '12', 60),
  ('Home: Dumbbell & Band Total Body', 5, 'Band lateral raise', 3, '15', 45),
  ('Home: Dumbbell & Band Total Body', 6, 'Dead bug', 3, '10 each side', 45),
  ('Home: Abs & Core', 1, 'Crunch', 3, '15', 45),
  ('Home: Abs & Core', 2, 'Bicycle crunch', 3, '20', 45),
  ('Home: Abs & Core', 3, 'Lying leg raise', 3, '12', 45),
  ('Home: Abs & Core', 4, 'Russian twist', 3, '20', 45),
  ('Home: Abs & Core', 5, 'Side plank', 3, '30s each side', 45),
  ('Home: Abs & Core', 6, 'Plank', 3, '45s', 45),
  ('Home: 10-Minute Abs', 1, 'Flutter kicks', 2, '30s', 20),
  ('Home: 10-Minute Abs', 2, 'Reverse crunch', 2, '15', 20),
  ('Home: 10-Minute Abs', 3, 'Bicycle crunch', 2, '30s', 20),
  ('Home: 10-Minute Abs', 4, 'Hollow hold', 2, '20s', 20),
  ('Home: 10-Minute Abs', 5, 'Mountain climbers', 2, '30s', 20)
)
insert into public.workout_templates (name, description, structure)
select t.name, t.description, (
  select jsonb_agg(jsonb_build_object('exerciseId', e.id, 'name', e.name, 'sets', i.sets, 'reps', i.reps, 'restSeconds', i.rest, 'notes', null) order by i.ord)
  from i join public.exercises e on e.owner_client_id is null and lower(e.name) = lower(i.exercise)
  where i.template = t.name
)
from t
where not exists (select 1 from public.workout_templates w where lower(w.name) = lower(t.name));
