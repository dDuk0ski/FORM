import type { SupabaseClient } from '@supabase/supabase-js';

import { nowUtcIso } from '@/lib/dates';
import type { Routine, RoutineExercise, RoutineService } from '@/types/routine';

export type RoutineClient = Pick<SupabaseClient, 'from' | 'rpc'>;

const OFFLINE = 'Check your connection and try again';

const COLUMNS =
    'id, name, weekdays, position, ' +
    'routine_exercises(exercise_id, position, target_sets, reps_min, reps_max, rest_seconds, ' +
    'exercises(name, category, equipment, primary_muscles))';

type ExerciseRow = Omit<RoutineExercise, 'exercise_name' | 'category' | 'equipment' | 'primary_muscles'> & {
    position: number;
    exercises: { name: string | null; category: string | null; equipment: string[] | null; primary_muscles: string[] | null } | null;
};

type RoutineRow = Omit<Routine, 'exercises'> & { routine_exercises: ExerciseRow[] | null };

export function toRoutine({ routine_exercises, ...row }: RoutineRow): Routine {
    const exercises = [...(routine_exercises ?? [])]
        .sort((a, b) => a.position - b.position)
        .map(({ exercises: catalog, position: _position, ...e }) => ({
            ...e,
            exercise_name: catalog?.name ?? 'Exercise',
            category: catalog?.category ?? null,
            equipment: catalog?.equipment ?? [],
            primary_muscles: catalog?.primary_muscles ?? [],
        }));
    return { ...row, weekdays: row.weekdays ?? [], exercises };
}

// the server's own messages for the cases a person can act on; anything else is a generic retry
function message(error: { message?: string }, fallback: string): string {
    const known = ['This routine has no exercises yet', 'Routine not found'];
    return known.find((m) => error.message?.includes(m)) ?? `${fallback} ${OFFLINE}`;
}

export function createSupabaseRoutineService(client: RoutineClient): RoutineService {
    return {
        async list() {
            const { data, error } = await client
                .from('routines')
                .select(COLUMNS)
                .is('archived_at', null)
                .order('position', { ascending: true })
                .order('created_at', { ascending: true });
            if (error) throw new Error(`Couldn’t load your routines. ${OFFLINE}`);
            return (data as unknown as RoutineRow[]).map(toRoutine);
        },

        async get(id) {
            const { data, error } = await client.from('routines').select(COLUMNS).eq('id', id).maybeSingle();
            if (error) throw new Error(`Couldn’t load this routine. ${OFFLINE}`);
            return data ? toRoutine(data as unknown as RoutineRow) : null;
        },

        // one transaction on the server: the routine and its whole exercise list
        async save(draft) {
            const { data, error } = await client.rpc('save_routine', {
                p_routine_id: draft.id,
                p_name: draft.name.trim(),
                p_weekdays: draft.weekdays,
                p_exercises: draft.exercises.map((e) => ({
                    exercise_id: e.exercise_id,
                    target_sets: e.target_sets,
                    reps_min: e.reps_min,
                    reps_max: e.reps_max,
                    rest_seconds: e.rest_seconds,
                })),
            });
            if (error) throw new Error(message(error, 'Couldn’t save the routine.'));
            return data as string;
        },

        async archive(id) {
            const { error } = await client.from('routines').update({ archived_at: nowUtcIso() }).eq('id', id);
            if (error) throw new Error(`Couldn’t archive the routine. ${OFFLINE}`);
        },

        async start(id, date) {
            const { data, error } = await client.rpc('start_routine', { p_routine_id: id, p_date: date });
            if (error) throw new Error(message(error, 'Couldn’t start the routine.'));
            const row = (data as { workout_id: string; workout_exercise_id: string }[] | null)?.[0];
            if (!row) throw new Error(`Couldn’t start the routine. ${OFFLINE}`);
            return { workoutId: row.workout_id, workoutExerciseId: row.workout_exercise_id };
        },
    };
}
