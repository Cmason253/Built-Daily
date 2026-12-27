-- BUILT DAILY — 0036 More starter exercises (machines, cables and accessories)
-- Adds 17 shared exercises to the library, each with written steps; the app draws an animated demo for
-- each one. Additive and idempotent: skips any name the shared library already has.

insert into public.exercises (name, category, equipment, instructions)
select v.name, v.category, v.equipment, v.instructions
from (values
  ('Quad extension', 'strength', 'Machine', 'Sit with your back against the pad and the roller on the front of your ankles. Straighten your legs until your knees are straight, squeeze your quads for a second, then lower slowly. Don''t let the weight stack slam.'),
  ('Hamstring curl', 'strength', 'Machine', 'Sit with the thigh pad snug and the roller just above your heels. Curl your heels down and back under the seat, pause, then let the pad rise slowly. Keep your hips down on the seat.'),
  ('Step-up', 'strength', 'Box', 'Put your whole foot on a sturdy box or bench. Drive through that heel to stand tall on the box, then step down slowly with the same leg. Do all reps on one side, then switch. Hold dumbbells to make it harder.'),
  ('Chest press machine', 'strength', 'Machine', 'Set the seat so the handles are at mid-chest. Back flat on the pad, press the handles straight out until your arms are almost straight, then bring them back slowly until you feel a stretch in your chest.'),
  ('Incline chest press machine', 'strength', 'Machine', 'Set the seat so the handles line up with your upper chest. Press up and out along the machine''s path, keeping your shoulders down and back. Lower slowly.'),
  ('Chest fly machine', 'strength', 'Machine', 'Sit tall with the handles at chest height and a soft bend in your elbows. Squeeze the handles together in front of your chest, pause, then open slowly until you feel a stretch. Don''t let your shoulders roll forward.'),
  ('Cable chest fly', 'strength', 'Cable', 'Set both pulleys high. Take a handle in each hand, step forward into a staggered stance and lean slightly forward. With soft elbows, bring your hands together in a wide hugging arc in front of your chest, then let them open slowly.'),
  ('Biceps curl machine', 'strength', 'Machine', 'Set the seat so your armpits sit snug at the top of the pad. Curl the handles up without lifting your elbows off the pad, squeeze, then lower until your arms are nearly straight.'),
  ('Dips', 'strength', 'Dip bars', 'Support yourself on the bars with straight arms and your shoulders down. Lean slightly forward and lower until your elbows reach about 90 degrees, then press back up. Use the assisted dip machine or a band if you can''t do full reps yet.'),
  ('Dumbbell hammer curl', 'strength', 'Dumbbells', 'Stand tall with a dumbbell in each hand, palms facing each other. Keep your elbows at your sides and curl the weights up, thumbs leading. Lower slowly all the way down.'),
  ('Cable biceps curl', 'strength', 'Cable', 'Attach a bar or handle to a low pulley and stand facing it. With your elbows at your sides, curl the handle up to your chest, squeeze, then lower slowly against the cable.'),
  ('Overhead triceps extension', 'strength', 'Dumbbell', 'Hold one dumbbell overhead with both hands (also called an overhead skull crusher). Keep your elbows pointing up and close to your head, lower the weight behind your head, then straighten your arms. Brace your core so your back doesn''t arch.'),
  ('Single-arm cable triceps extension', 'strength', 'Cable', 'Set a handle on a high pulley. With one hand and your elbow pinned at your side, push down until your arm is straight, then control it back up. Finish all reps, then switch arms.'),
  ('Shoulder press machine', 'strength', 'Machine', 'Set the seat so the handles start at shoulder height. Back on the pad, press straight up without shrugging, then lower with control to shoulder height.'),
  ('Dumbbell lateral raise', 'strength', 'Dumbbells', 'Stand tall with light dumbbells at your sides and a slight bend in your elbows. Raise your arms out to the sides until they reach shoulder height, leading with your elbows, then lower slowly. Use a weight you can lift without swinging.'),
  ('Dumbbell front raise', 'strength', 'Dumbbells', 'Stand tall with dumbbells in front of your thighs. Raise them straight in front of you to shoulder height, pause, then lower slowly. Keep your core braced and don''t swing.'),
  ('Rear delt machine', 'strength', 'Machine', 'Sit facing the pad with your chest against it and the handles at shoulder height. Sweep your arms out and back in a wide arc, squeeze between your shoulder blades, then return slowly. Also called a reverse pec deck.')
) as v(name, category, equipment, instructions)
where not exists (
  select 1 from public.exercises e where e.owner_client_id is null and lower(e.name) = lower(v.name)
);
