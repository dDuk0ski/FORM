import type { SupabaseClient } from '@supabase/supabase-js';

import type {
  AddWorkoutExerciseRequest,
  CreateWorkoutRequest,
  Exercise,
  LogWorkoutSetRequest,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from '@/types/workout';

export type WorkoutsClient = Pick<SupabaseClient, 'from'>;

export class WorkoutServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WorkoutServiceError';
  }
}

type DbError = {
  message: string;
};

function checkError(error: DbError | null): void {
  if (error) {
    throw new WorkoutServiceError(error.message);
  }
}

const EXERCISE_COLUMNS =
  'id, name, muscle_group, category, equipment, primary_muscles, ' +
  'secondary_muscles, movement_pattern, instructions';

const WORKOUT_COLUMNS = 'id, name, date, duration_minutes';

const WORKOUT_EXERCISE_COLUMNS =
  'id, workout_id, exercise_id, position, prescribed_sets, ' +
  'prescribed_reps_min, prescribed_reps_max, prescribed_rir, ' +
  'prescribed_weight_kg, rest_seconds, progression_action';

const WORKOUT_SET_COLUMNS =
  'id, workout_exercise_id, set_index, weight_kg, reps, rir, completed, logged_at';

export function createWorkoutService(client: WorkoutsClient) {
  return {
    async listExercises(): Promise<Exercise[]> {
      const { data, error } = await client
        .from('exercises')
        .select(EXERCISE_COLUMNS)
        .order('name', { ascending: true });

      checkError(error);
      return (data ?? []) as unknown as Exercise[];
    },

    async listWorkouts(): Promise<Workout[]> {
      const { data, error } = await client
        .from('workouts')
        .select(WORKOUT_COLUMNS)
        .order('date', { ascending: false });

      checkError(error);
      return (data ?? []) as Workout[];
    },

    async createWorkout(request: CreateWorkoutRequest): Promise<Workout> {
      const { data, error } = await client
        .from('workouts')
        .insert({
          name: request.name ?? null,
          ...(request.date ? { date: request.date } : {}),
        })
        .select(WORKOUT_COLUMNS)
        .single();

      checkError(error);
      if (!data) {
        throw new WorkoutServiceError('Workout was created without a returned record.');
      }
      return data as Workout;
    },

    async addExercise(
      request: AddWorkoutExerciseRequest,
    ): Promise<WorkoutExercise> {
      const { data, error } = await client
        .from('workout_exercises')
        .insert({
          workout_id: request.workout_id,
          exercise_id: request.exercise_id,
          position: request.position ?? null,
          prescribed_sets: request.prescribed_sets ?? null,
          prescribed_reps_min: request.prescribed_reps_min ?? null,
          prescribed_reps_max: request.prescribed_reps_max ?? null,
          prescribed_rir: request.prescribed_rir ?? null,
          prescribed_weight_kg: request.prescribed_weight_kg ?? null,
          rest_seconds: request.rest_seconds ?? null,
          progression_action: request.progression_action ?? null,
        })
        .select(WORKOUT_EXERCISE_COLUMNS)
        .single();

      checkError(error);
      if (!data) {
        throw new WorkoutServiceError('Exercise was added without a returned record.');
      }
      return Object.assign({}, data, { exercise: null }) as unknown as WorkoutExercise;
    },

    async listWorkoutExercises(workoutId: string): Promise<WorkoutExercise[]> {
      const { data, error } = await client
        .from('workout_exercises')
        .select(`${WORKOUT_EXERCISE_COLUMNS}, exercise:exercises(${EXERCISE_COLUMNS})`)
        .eq('workout_id', workoutId)
        .order('position', { ascending: true });

      checkError(error);
      return (data ?? []) as unknown as WorkoutExercise[];
    },

    async listSets(workoutExerciseId: string): Promise<WorkoutSet[]> {
      const { data, error } = await client
        .from('workout_sets')
        .select(WORKOUT_SET_COLUMNS)
        .eq('workout_exercise_id', workoutExerciseId)
        .is('deleted_at', null)
        .order('set_index', { ascending: true });

      checkError(error);
      return (data ?? []) as WorkoutSet[];
    },

    async logSet(request: LogWorkoutSetRequest): Promise<WorkoutSet> {
      const { data, error } = await client
        .from('workout_sets')
        .insert({
          workout_exercise_id: request.workout_exercise_id,
          set_index: request.set_index,
          weight_kg: request.weight_kg,
          reps: request.reps,
          rir: request.rir ?? null,
          completed: request.completed ?? true,
        })
        .select(WORKOUT_SET_COLUMNS)
        .single();

      checkError(error);
      if (!data) {
        throw new WorkoutServiceError('Set was logged without a returned record.');
      }
      return data as WorkoutSet;
    },

    async correctSet(setId: string): Promise<void> {
      const { error } = await client
        .from('workout_sets')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', setId)
        .is('deleted_at', null);

      checkError(error);
    },
  };
}

export type WorkoutService = ReturnType<typeof createWorkoutService>;
