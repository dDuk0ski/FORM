-- Demo account seed: three weeks of realistic use for one account, so Today, Progress, Cook and
-- Train all have something to show. Run it in the Supabase SQL editor (it runs as the database
-- owner, so row-level security does not get in the way). No keys or passwords are involved.
--
-- 1. Create the account first: sign up in the app, or Dashboard > Authentication > Add user
--    (tick "Auto Confirm User"). Use an address nobody else uses.
-- 2. Put that address in demo_email below and run the whole file.
-- 3. Running it again wipes and rebuilds that one account's data, nobody else's.
--
-- Foods and exercises are looked up by name in the catalog; anything not found is skipped and
-- listed in the NOTICE output at the end, so the script never fails on a missing food.

DO $seed$
DECLARE
    demo_email CONSTANT TEXT := 'demo@form.app';   -- << change this
    tz CONSTANT TEXT := 'America/Detroit';

    uid UUID;
    today DATE;
    d DATE;
    i INT;
    w UUID;
    we UUID;
    r UUID;
    sm UUID;
    fid UUID;
    eid UUID;
    missing TEXT[] := '{}';
    -- name pattern for each food the account eats, most specific first
    food_ids JSONB := '{}';
    food_patterns CONSTANT JSONB := '{
        "oats":        ["%oats%regular%quick%dry%", "%cereals, oats%", "%oats%"],
        "banana":      ["bananas, raw%", "%banana%raw%"],
        "yogurt":      ["%yogurt, greek, plain, nonfat%", "%yogurt%greek%plain%", "%greek yogurt%"],
        "chicken":     ["%chicken%breast%meat only%cooked%roasted%", "%chicken%breast%cooked%", "%chicken breast%"],
        "rice":        ["%rice, white%long-grain%cooked%", "%rice, white%cooked%", "%white rice%"],
        "broccoli":    ["%broccoli%cooked%boiled%", "%broccoli%raw%", "%broccoli%"],
        "salmon":      ["%salmon, atlantic, farmed, cooked%", "%salmon%cooked%", "%salmon%"],
        "potato":      ["%potatoes, baked, flesh and skin%", "%potato%baked%", "%potato%"],
        "olive_oil":   ["%oil, olive%", "%olive oil%"],
        "eggs":        ["%egg, whole, cooked, hard-boiled%", "%egg, whole%cooked%", "%egg, whole%"],
        "apple":       ["apples, raw, with skin%", "%apple%raw%"],
        "peanut_butter": ["%peanut butter, smooth%", "%peanut butter%"],
        "spinach":     ["spinach, raw%", "%spinach%"],
        "milk":        ["%milk, reduced fat%2%%", "%milk, lowfat%", "%milk%"]
    }';
    key TEXT;
    pat TEXT;
    -- what a day of eating looks like: [food key, meal, grams, hour]
    day_plan CONSTANT JSONB := '[
        ["oats", "breakfast", 60, 8], ["banana", "breakfast", 120, 8], ["yogurt", "breakfast", 170, 8],
        ["chicken", "lunch", 150, 13], ["rice", "lunch", 200, 13], ["broccoli", "lunch", 100, 13],
        ["eggs", "snack", 100, 16], ["apple", "snack", 180, 16],
        ["salmon", "dinner", 150, 19], ["potato", "dinner", 220, 19], ["olive_oil", "dinner", 10, 19],
        ["spinach", "dinner", 60, 19]
    ]';
    item JSONB;
    grams NUMERIC;

    -- training: Push Monday, Pull Wednesday, Legs Friday. [exercise name, sets, reps, start kg, kg added per week]
    push_plan CONSTANT JSONB := '[["barbell bench press", 4, 8, 70, 2.5], ["barbell seated overhead press", 3, 8, 40, 1.25],
                                  ["dumbbell incline bench press", 3, 10, 24, 1], ["cable pushdown", 3, 12, 25, 1.25]]';
    pull_plan CONSTANT JSONB := '[["barbell bent over row", 4, 8, 60, 2.5], ["pull-up", 3, 8, 0, 0],
                                  ["cable seated row", 3, 10, 55, 2.5], ["dumbbell biceps curl", 3, 12, 12, 0.5]]';
    legs_plan CONSTANT JSONB := '[["barbell full squat", 4, 6, 100, 5], ["barbell romanian deadlift", 3, 8, 90, 2.5],
                                  ["sled 45° leg press", 3, 10, 160, 5], ["dumbbell lunge", 3, 10, 20, 1]]';
    plan JSONB;
    ex JSONB;
    week INT;
    s INT;
    kg NUMERIC;
    pos INT;
BEGIN
    SELECT id INTO uid FROM auth.users WHERE lower(email) = lower(demo_email);
    IF uid IS NULL THEN
        RAISE EXCEPTION 'No account with email %. Create it first (step 1 at the top).', demo_email;
    END IF;
    today := (now() AT TIME ZONE tz)::date;

    -- start clean, for this account only. Pantry first: deleting logs gives stock back.
    DELETE FROM public.pantry_items WHERE user_id = uid;
    DELETE FROM public.food_logs WHERE user_id = uid;
    DELETE FROM public.workouts WHERE user_id = uid;
    DELETE FROM public.body_metrics WHERE user_id = uid;
    DELETE FROM public.readiness_checkins WHERE user_id = uid;
    DELETE FROM public.routines WHERE user_id = uid;
    DELETE FROM public.saved_meals WHERE user_id = uid;
    DELETE FROM public.training_preferences WHERE user_id = uid;

    -- look the foods up once
    FOR key IN SELECT jsonb_object_keys(food_patterns) LOOP
        fid := NULL;
        FOR pat IN SELECT jsonb_array_elements_text(food_patterns -> key) LOOP
            SELECT f.id INTO fid FROM public.foods f
            WHERE f.created_by IS NULL AND f.name ILIKE pat
            ORDER BY length(f.name) LIMIT 1;
            EXIT WHEN fid IS NOT NULL;
        END LOOP;
        IF fid IS NULL THEN missing := missing || ('food: ' || key);
        ELSE food_ids := food_ids || jsonb_build_object(key, fid); END IF;
    END LOOP;

    -- profile: a 23-year-old lifter cutting a little, imperial units
    UPDATE public.profiles SET
        sex = 'male', birth_date = DATE '2003-05-14', height_cm = 180, goal = 'lose',
        activity_level = 'moderate', units = 'imperial', timezone = tz
    WHERE id = uid;

    -- 21 mornings of weigh-ins, trending down about 0.5 kg a week with day-to-day noise
    FOR i IN 0..20 LOOP
        d := today - (20 - i);
        INSERT INTO public.body_metrics (user_id, date, weight_kg)
        VALUES (uid, d, round((83.4 - 0.07 * i + 0.35 * sin(i * 1.7))::numeric, 1));
    END LOOP;

    -- 14 days of check-ins
    FOR i IN 0..13 LOOP
        d := today - i;
        INSERT INTO public.readiness_checkins (user_id, date, sleep_h, soreness, stress)
        VALUES (uid, d, round((7.2 + 0.6 * sin(i * 2.1))::numeric, 1), 2 + (i % 3 = 0)::int, 2 + (i % 4 = 0)::int);
    END LOOP;

    -- 20 days of food, plus breakfast and lunch today. Portions wobble a little day to day.
    FOR i IN 0..20 LOOP
        d := today - (20 - i);
        FOR item IN SELECT * FROM jsonb_array_elements(day_plan) LOOP
            CONTINUE WHEN NOT food_ids ? (item ->> 0);
            CONTINUE WHEN d = today AND (item ->> 3)::int > 13;
            -- skip a snack now and then so the log looks real
            CONTINUE WHEN item ->> 1 = 'snack' AND i % 5 = 2;
            grams := round(((item ->> 2)::numeric * (1 + 0.1 * sin(i + length(item ->> 0)))::numeric), 0);
            INSERT INTO public.food_logs (user_id, logged_at, meal, food_id, grams, source)
            VALUES (uid, ((d + make_time((item ->> 3)::int, 15, 0)) AT TIME ZONE tz), item ->> 1,
                    (food_ids ->> (item ->> 0))::uuid, grams, 'manual');
        END LOOP;
    END LOOP;

    -- training setup: Push / Pull / Legs, 3 days, an hour, full gym
    INSERT INTO public.training_preferences (user_id, goal, experience, split, days_per_week, session_minutes, equipment)
    VALUES (uid, 'hypertrophy', 'intermediate', 'push_pull_legs', 3, 60,
            ARRAY['body_weight', 'dumbbell', 'barbell', 'ez_barbell', 'olympic_barbell', 'trap_bar', 'cable',
                  'leverage_machine', 'smith_machine', 'sled_machine', 'assisted', 'kettlebell',
                  'resistance_band', 'pull_up_bar', 'bench']);

    -- three weeks of workouts, Mon/Wed/Fri, every lift a little heavier each week (strength records)
    FOR i IN 1..21 LOOP
        d := today - i;
        CONTINUE WHEN extract(isodow FROM d) NOT IN (1, 3, 5);
        week := 3 - (i - 1) / 7;   -- 1 = oldest week, 3 = last week
        plan := CASE extract(isodow FROM d) WHEN 1 THEN push_plan WHEN 3 THEN pull_plan ELSE legs_plan END;
        INSERT INTO public.workouts (user_id, name, date, duration_minutes, session_rpe)
        VALUES (uid, CASE extract(isodow FROM d) WHEN 1 THEN 'Push' WHEN 3 THEN 'Pull' ELSE 'Legs' END,
                d, 55 + (i % 3) * 5, 7 + (i % 2))
        RETURNING id INTO w;
        pos := 0;
        FOR ex IN SELECT * FROM jsonb_array_elements(plan) LOOP
            SELECT e.id INTO eid FROM public.exercises e WHERE lower(e.name) = ex ->> 0 LIMIT 1;
            IF eid IS NULL THEN
                IF NOT ('exercise: ' || (ex ->> 0)) = ANY (missing) THEN missing := missing || ('exercise: ' || (ex ->> 0)); END IF;
                CONTINUE;
            END IF;
            pos := pos + 1;
            INSERT INTO public.workout_exercises (workout_id, exercise_id, position, prescribed_sets, prescribed_reps_min, prescribed_reps_max, rest_seconds)
            VALUES (w, eid, pos, (ex ->> 1)::int, (ex ->> 2)::int - 2, (ex ->> 2)::int + 2, 120)
            RETURNING id INTO we;
            kg := (ex ->> 3)::numeric + (ex ->> 4)::numeric * (week - 1);
            FOR s IN 1..(ex ->> 1)::int LOOP
                INSERT INTO public.workout_sets (workout_exercise_id, set_index, weight_kg, reps, rir, completed, logged_at)
                VALUES (we, s, kg, (ex ->> 2)::int - (s = (ex ->> 1)::int)::int, CASE WHEN s = (ex ->> 1)::int THEN 1 ELSE 2 END,
                        true, ((d + make_time(17, 30, 0)) AT TIME ZONE tz) + make_interval(mins => pos * 12 + s * 3));
            END LOOP;
        END LOOP;
    END LOOP;

    -- the same split as routines, scheduled (0 = Monday), so today reads as a training day
    FOREACH key IN ARRAY ARRAY['Push', 'Pull', 'Legs'] LOOP
        plan := CASE key WHEN 'Push' THEN push_plan WHEN 'Pull' THEN pull_plan ELSE legs_plan END;
        INSERT INTO public.routines (user_id, name, weekdays, position)
        VALUES (uid, key, CASE key WHEN 'Push' THEN ARRAY[0]::smallint[] WHEN 'Pull' THEN ARRAY[2]::smallint[] ELSE ARRAY[4]::smallint[] END,
                CASE key WHEN 'Push' THEN 1 WHEN 'Pull' THEN 2 ELSE 3 END)
        RETURNING id INTO r;
        pos := 0;
        FOR ex IN SELECT * FROM jsonb_array_elements(plan) LOOP
            SELECT e.id INTO eid FROM public.exercises e WHERE lower(e.name) = ex ->> 0 LIMIT 1;
            CONTINUE WHEN eid IS NULL;
            pos := pos + 1;
            INSERT INTO public.routine_exercises (routine_id, exercise_id, position, target_sets, reps_min, reps_max, rest_seconds)
            VALUES (r, eid, pos, (ex ->> 1)::int, (ex ->> 2)::int - 2, (ex ->> 2)::int + 2, 120);
        END LOOP;
    END LOOP;

    -- a saved meal for one-tap logging
    IF food_ids ? 'oats' THEN
        INSERT INTO public.saved_meals (user_id, name, meal) VALUES (uid, 'Usual breakfast', 'breakfast') RETURNING id INTO sm;
        pos := 0;
        FOREACH key IN ARRAY ARRAY['oats', 'banana', 'yogurt'] LOOP
            CONTINUE WHEN NOT food_ids ? key;
            INSERT INTO public.saved_meal_items (saved_meal_id, food_id, grams, position)
            VALUES (sm, (food_ids ->> key)::uuid, CASE key WHEN 'oats' THEN 60 WHEN 'banana' THEN 120 ELSE 170 END, pos);
            pos := pos + 1;
        END LOOP;
    END IF;

    -- the pantry, added after the food history so old meals don't eat it. A couple of items
    -- run out soon, so "Use it up" and the brief have something to say.
    FOR item IN SELECT * FROM jsonb_array_elements('[
        ["chicken", "Chicken breast", 900, 3, "protein"], ["eggs", "Eggs", 600, 14, "protein"],
        ["salmon", "Salmon fillet", 300, 2, "protein"], ["yogurt", "Greek yogurt", 500, 5, "dairy"],
        ["milk", "Milk", 1000, 6, "dairy"], ["broccoli", "Broccoli", 400, 2, "produce"],
        ["spinach", "Spinach", 200, 3, "produce"], ["banana", "Bananas", 360, 4, "produce"],
        ["apple", "Apples", 540, 12, "produce"], ["potato", "Potatoes", 1500, 20, "produce"],
        ["rice", "White rice", 1800, null, "other"], ["oats", "Oats", 800, null, "other"],
        ["olive_oil", "Olive oil", 450, null, "other"], ["peanut_butter", "Peanut butter", 400, null, "other"]
    ]'::jsonb) LOOP
        CONTINUE WHEN NOT food_ids ? (item ->> 0);
        INSERT INTO public.pantry_items (user_id, name, quantity, unit, expiration_date, category, food_id, grams)
        VALUES (uid, item ->> 1, (item ->> 2)::numeric, 'g',
                CASE WHEN item -> 3 = 'null'::jsonb THEN NULL ELSE today + (item ->> 3)::int END,
                item ->> 4, (food_ids ->> (item ->> 0))::uuid, (item ->> 2)::numeric);
    END LOOP;

    RAISE NOTICE 'Seeded % (%): 21 weigh-ins, 14 check-ins, % food logs, % workouts, 3 routines, % pantry items.',
        demo_email, uid,
        (SELECT count(*) FROM public.food_logs WHERE user_id = uid),
        (SELECT count(*) FROM public.workouts WHERE user_id = uid),
        (SELECT count(*) FROM public.pantry_items WHERE user_id = uid);
    IF array_length(missing, 1) > 0 THEN
        RAISE NOTICE 'Not found in the catalog, skipped: %', array_to_string(missing, ', ');
    END IF;
END
$seed$;
