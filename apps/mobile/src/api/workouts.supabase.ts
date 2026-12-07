import { nowUtcIso, todayLocal } from '@/lib/dates';
import type { ExerciseId } from '@/types/api';
import type { NewSet, Workout, WorkoutDetail, WorkoutExercise, WorkoutService, WorkoutSet } from '@/types/workout';

import { supabase } from './supabase';

const WORKOUT_COLUMNS = 'id, name, date, duration_minutes';
const EXERCISE_COLUMNS =
    'id, workout_id, exercise_id, position, prescribed_sets, prescribed_reps_min, prescribed_reps_max, ' +
    'prescribed_rir, prescribed_weight_kg, rest_seconds, exercises(name, category, equipment, primary_muscles, secondary_muscles)';
const SET_COLUMNS = 'id, workout_exercise_id, set_index, weight_kg, reps, rir, logged_at, deleted_at';

const OFFLINE = 'Check your connection and try again';

type Numeric = number | string | null;

// decimal columns come back as strings
function num(value: Numeric): number | null {
    return value === null ? null : Number(value);
}

type ExerciseRow = Omit<WorkoutExercise, 'exercise_name' | 'muscles' | 'category' | 'equipment' | 'prescribed_rir' | 'prescribed_weight_kg'> & {
    prescribed_rir: Numeric;
    prescribed_weight_kg: Numeric;
    exercises: {
        name: string | null;
        category: string | null;
        equipment: string[] | null;
        primary_muscles: string[];
        secondary_muscles: string[];
    } | null;
};

type SetRow = Omit<WorkoutSet, 'weight_kg' | 'rir'> & {
    weight_kg: Numeric;
    rir: Numeric;
    deleted_at: string | null;
};

function toExercise({ exercises, ...row }: ExerciseRow): WorkoutExercise {
    return {
        ...row,
        exercise_name: exercises?.name ?? 'Exercise',
        muscles: [...(exercises?.primary_muscles ?? []), ...(exercises?.secondary_muscles ?? [])],
        category: exercises?.category ?? null,
        equipment: exercises?.equipment ?? [],
        prescribed_rir: num(row.prescribed_rir),
        prescribed_weight_kg: num(row.prescribed_weight_kg),
    };
}

function toSet({ deleted_at: _deleted, ...row }: SetRow): WorkoutSet {
    return { ...row, weight_kg: num(row.weight_kg) ?? 0, rir: num(row.rir) };
}

export const supabaseWorkouts: WorkoutService = {
    async listRecent(limit = 20) {
        const { data, error } = await supabase
            .from('workouts')
            .select(WORKOUT_COLUMNS)
            .order('date', { ascending: false, nullsFirst: false })
            .limit(limit);
        if (error) throw new Error(`Couldn’t load your workouts. ${OFFLINE}`);
        return data as Workout[];
    },

    async get(id) {
        const { data, error } = await supabase
            .from('workouts')
            .select(`${WORKOUT_COLUMNS}, workout_exercises(${EXERCISE_COLUMNS}, workout_sets(${SET_COLUMNS}))`)
            .eq('id', id)
            .maybeSingle();
        if (error) throw new Error(`Couldn’t load this workout. ${OFFLINE}`);
        if (!data) return null;

        const { workout_exercises, ...workout } = data as unknown as Workout & {
            workout_exercises: (ExerciseRow & { workout_sets: SetRow[] })[];
        };
        const exercises = workout_exercises
            .map(({ workout_sets, ...row }) => ({
                ...toExercise(row),
                sets: workout_sets
                    .filter((s) => s.deleted_at === null)
                    .map(toSet)
                    .sort((a, b) => a.set_index - b.set_index),
            }))
            .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
        return { ...workout, exercises } satisfies WorkoutDetail;
    },

    async start(name) {
        const { data, error } = await supabase
            .from('workouts')
            .insert({ name, date: todayLocal() })
            .select(WORKOUT_COLUMNS)
            .single();
        if (error) throw new Error(`Couldn’t start the workout. ${OFFLINE}`);
        return data as Workout;
    },

    // session_rpe is 1 to 10 (the column's check); anything else is saved as not rated
    async finish(id, durationMinutes, rpe) {
        const sessionRpe = rpe !== null && Number.isInteger(rpe) && rpe >= 1 && rpe <= 10 ? rpe : null;
        const { error } = await supabase
            .from('workouts')
            .update({ duration_minutes: durationMinutes, session_rpe: sessionRpe })
            .eq('id', id);
        if (error) throw new Error(`Couldn’t finish the workout. ${OFFLINE}`);
    },

    // workout_exercises and their sets cascade
    async discard(id) {
        const { error } = await supabase.from('workouts').delete().eq('id', id);
        if (error) throw new Error(`Couldn’t discard the workout. ${OFFLINE}`);
    },

    async addExercise(workoutId: string, exerciseId: ExerciseId) {
        const { count, error: countError } = await supabase
            .from('workout_exercises')
            .select('id', { count: 'exact', head: true })
            .eq('workout_id', workoutId);
        if (countError) throw new Error(`Couldn’t add the exercise. ${OFFLINE}`);

        const { data, error } = await supabase
            .from('workout_exercises')
            .insert({ workout_id: workoutId, exercise_id: exerciseId, position: (count ?? 0) + 1 })
            .select(EXERCISE_COLUMNS)
            .single();
        if (error) throw new Error(`Couldn’t add the exercise. ${OFFLINE}`);
        return toExercise(data as unknown as ExerciseRow);
    },

    async removeExercise(workoutExerciseId) {
        const { error } = await supabase.from('workout_exercises').delete().eq('id', workoutExerciseId);
        if (error) throw new Error(`Couldn’t remove the exercise. ${OFFLINE}`);
    },

    async logSet(workoutExerciseId: string, set: NewSet) {
        const { data, error } = await supabase
            .from('workout_sets')
            .insert({ workout_exercise_id: workoutExerciseId, ...set })
            .select(SET_COLUMNS)
            .single();
        if (error) throw new Error(`Couldn’t save the set. ${OFFLINE}`);
        return toSet(data as SetRow);
    },

    async removeSet(setId) {
        const { error } = await supabase.from('workout_sets').update({ deleted_at: nowUtcIso() }).eq('id', setId);
        if (error) throw new Error(`Couldn’t remove the set. ${OFFLINE}`);
    },
};
