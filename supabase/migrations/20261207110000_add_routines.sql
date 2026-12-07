-- Routines: named workout days the user builds (exercises with target sets, rep range and rest)
-- and starts in one tap. Starting copies the routine into a workout's exercises as the
-- prescription, so editing a routine later never changes past workouts.

CREATE TABLE public.routines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
    name VARCHAR NOT NULL,
    -- 0 = Monday ... 6 = Sunday. Empty means not scheduled.
    weekdays SMALLINT[] NOT NULL DEFAULT '{}',
    position INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    archived_at TIMESTAMP WITH TIME ZONE,

    CONSTRAINT routines_name_check CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
    CONSTRAINT routines_weekdays_check CHECK (weekdays <@ ARRAY[0, 1, 2, 3, 4, 5, 6]::SMALLINT[])
);

CREATE INDEX routines_user_position_idx ON public.routines (user_id, position) WHERE archived_at IS NULL;

CREATE TABLE public.routine_exercises (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    routine_id UUID NOT NULL REFERENCES public.routines(id) ON DELETE CASCADE,
    exercise_id UUID NOT NULL REFERENCES public.exercises(id),
    position INTEGER NOT NULL,
    target_sets INTEGER NOT NULL DEFAULT 3,
    reps_min INTEGER NOT NULL DEFAULT 8,
    reps_max INTEGER NOT NULL DEFAULT 12,
    rest_seconds INTEGER NOT NULL DEFAULT 90,

    CONSTRAINT routine_exercises_position_unique UNIQUE (routine_id, position),
    CONSTRAINT routine_exercises_position_check CHECK (position >= 1),
    CONSTRAINT routine_exercises_target_sets_check CHECK (target_sets BETWEEN 1 AND 20),
    CONSTRAINT routine_exercises_reps_check CHECK (reps_min >= 1 AND reps_min <= reps_max AND reps_max <= 100),
    CONSTRAINT routine_exercises_rest_seconds_check CHECK (rest_seconds BETWEEN 0 AND 600)
);

CREATE INDEX routine_exercises_exercise_idx ON public.routine_exercises (exercise_id);

ALTER TABLE public.routines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_exercises ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own routines"
ON public.routines
FOR SELECT
TO authenticated
USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can create their own routines"
ON public.routines
FOR INSERT
TO authenticated
WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can update their own routines"
ON public.routines
FOR UPDATE
TO authenticated
USING ((SELECT auth.uid()) = user_id)
WITH CHECK ((SELECT auth.uid()) = user_id);

-- No DELETE policy on routines: they are archived through archived_at.

CREATE POLICY "Users can view exercises of their own routines"
ON public.routine_exercises
FOR SELECT
TO authenticated
USING (EXISTS (
    SELECT 1 FROM public.routines r
    WHERE r.id = routine_exercises.routine_id AND r.user_id = (SELECT auth.uid())
));

CREATE POLICY "Users can add exercises to their own routines"
ON public.routine_exercises
FOR INSERT
TO authenticated
WITH CHECK (EXISTS (
    SELECT 1 FROM public.routines r
    WHERE r.id = routine_exercises.routine_id AND r.user_id = (SELECT auth.uid())
));

CREATE POLICY "Users can update exercises of their own routines"
ON public.routine_exercises
FOR UPDATE
TO authenticated
USING (EXISTS (
    SELECT 1 FROM public.routines r
    WHERE r.id = routine_exercises.routine_id AND r.user_id = (SELECT auth.uid())
))
WITH CHECK (EXISTS (
    SELECT 1 FROM public.routines r
    WHERE r.id = routine_exercises.routine_id AND r.user_id = (SELECT auth.uid())
));

CREATE POLICY "Users can remove exercises from their own routines"
ON public.routine_exercises
FOR DELETE
TO authenticated
USING (EXISTS (
    SELECT 1 FROM public.routines r
    WHERE r.id = routine_exercises.routine_id AND r.user_id = (SELECT auth.uid())
));

GRANT SELECT, INSERT, UPDATE ON public.routines TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.routines TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.routine_exercises TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.routine_exercises TO service_role;

-- Create or replace a routine and its whole exercise list in one transaction, so a failed save
-- never leaves a routine half written. p_routine_id null creates a new one (at the end of the
-- list). p_exercises is an ordered JSON array of
-- { exercise_id, target_sets, reps_min, reps_max, rest_seconds }; positions follow the array.
-- Runs as the caller, so row-level security decides which routine can be written.
CREATE OR REPLACE FUNCTION public.save_routine(
    p_routine_id UUID,
    p_name VARCHAR,
    p_weekdays SMALLINT[],
    p_exercises JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_id UUID;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;
    IF p_exercises IS NULL OR jsonb_typeof(p_exercises) <> 'array' THEN
        RAISE EXCEPTION 'Exercises must be a list';
    END IF;

    IF p_routine_id IS NULL THEN
        INSERT INTO public.routines (user_id, name, weekdays, position)
        VALUES (
            v_user_id,
            btrim(p_name),
            COALESCE(p_weekdays, '{}'),
            COALESCE((
                SELECT MAX(position) + 1 FROM public.routines
                WHERE user_id = v_user_id AND archived_at IS NULL
            ), 0)
        )
        RETURNING id INTO v_id;
    ELSE
        UPDATE public.routines
        SET name = btrim(p_name), weekdays = COALESCE(p_weekdays, '{}')
        WHERE id = p_routine_id AND archived_at IS NULL
        RETURNING id INTO v_id;
        IF v_id IS NULL THEN
            RAISE EXCEPTION 'Routine not found';
        END IF;
        DELETE FROM public.routine_exercises WHERE routine_id = v_id;
    END IF;

    INSERT INTO public.routine_exercises (
        routine_id, exercise_id, position, target_sets, reps_min, reps_max, rest_seconds
    )
    SELECT
        v_id,
        (item ->> 'exercise_id')::UUID,
        ordinality::INTEGER,
        (item ->> 'target_sets')::INTEGER,
        (item ->> 'reps_min')::INTEGER,
        (item ->> 'reps_max')::INTEGER,
        (item ->> 'rest_seconds')::INTEGER
    FROM jsonb_array_elements(p_exercises) WITH ORDINALITY AS t(item, ordinality);

    RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_routine(UUID, VARCHAR, SMALLINT[], JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_routine(UUID, VARCHAR, SMALLINT[], JSONB) TO authenticated;

-- Start a routine on p_date (the user's local day, which the app knows): add one
-- workout_exercises row per routine exercise to that day's unfinished workout, or to a new
-- workout named after the routine. Targets are copied into the prescription columns, so the
-- workout keeps them whatever happens to the routine later. Returns the workout and the first
-- exercise added, which is where the logger opens. Runs as the caller under row-level security.
CREATE OR REPLACE FUNCTION public.start_routine(p_routine_id UUID, p_date DATE)
RETURNS TABLE (workout_id UUID, workout_exercise_id UUID)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_name VARCHAR;
    v_workout_id UUID;
    v_offset INTEGER;
    v_first UUID;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    SELECT r.name INTO v_name
    FROM public.routines r
    WHERE r.id = p_routine_id AND r.archived_at IS NULL;
    IF v_name IS NULL THEN
        RAISE EXCEPTION 'Routine not found';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.routine_exercises re WHERE re.routine_id = p_routine_id) THEN
        RAISE EXCEPTION 'This routine has no exercises yet';
    END IF;

    SELECT w.id INTO v_workout_id
    FROM public.workouts w
    WHERE w.user_id = v_user_id AND w.date = p_date AND w.duration_minutes IS NULL
    LIMIT 1;

    IF v_workout_id IS NULL THEN
        INSERT INTO public.workouts (user_id, name, date)
        VALUES (v_user_id, v_name, p_date)
        RETURNING id INTO v_workout_id;
    END IF;

    SELECT COALESCE(MAX(we.position), 0) INTO v_offset
    FROM public.workout_exercises we
    WHERE we.workout_id = v_workout_id;

    INSERT INTO public.workout_exercises (
        workout_id, exercise_id, position,
        prescribed_sets, prescribed_reps_min, prescribed_reps_max, rest_seconds
    )
    SELECT
        v_workout_id, re.exercise_id, v_offset + re.position,
        re.target_sets, re.reps_min, re.reps_max, re.rest_seconds
    FROM public.routine_exercises re
    WHERE re.routine_id = p_routine_id;

    SELECT we.id INTO v_first
    FROM public.workout_exercises we
    WHERE we.workout_id = v_workout_id AND we.position > v_offset
    ORDER BY we.position
    LIMIT 1;

    RETURN QUERY SELECT v_workout_id, v_first;
END;
$$;

REVOKE ALL ON FUNCTION public.start_routine(UUID, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_routine(UUID, DATE) TO authenticated;
