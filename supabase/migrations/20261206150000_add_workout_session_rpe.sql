-- How hard the whole session felt, asked when a workout is finished (optional), and the training
-- load it gives: session RPE times minutes, summed per day for readiness.

ALTER TABLE public.workouts
ADD COLUMN session_rpe SMALLINT,
ADD COLUMN training_load INTEGER GENERATED ALWAYS AS (session_rpe * duration_minutes) STORED;

ALTER TABLE public.workouts
ADD CONSTRAINT workouts_session_rpe_check
CHECK (session_rpe BETWEEN 1 AND 10);
