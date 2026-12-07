import type { ExerciseId, IsoDate, IsoDateTime } from './api';

// duration is null until the workout is finished
export interface Workout {
    id: string;
    name: string | null;
    date: IsoDate | null;
    duration_minutes: number | null;
}

// what the model planned for one exercise. all null for exercises the user added themselves
export interface WorkoutExercise {
    id: string;
    workout_id: string;
    exercise_id: ExerciseId;
    exercise_name: string;
    muscles: string[];
    // from the catalog, decides which logger the exercise gets
    category: string | null;
    equipment: string[];
    position: number | null;
    prescribed_sets: number | null;
    prescribed_reps_min: number | null;
    prescribed_reps_max: number | null;
    prescribed_rir: number | null;
    prescribed_weight_kg: number | null;
    rest_seconds: number | null;
}

// one set the user actually did
export interface WorkoutSet {
    id: string;
    workout_exercise_id: string;
    set_index: number;
    weight_kg: number;
    reps: number;
    rir: number | null;
    logged_at: IsoDateTime;
}

export type WorkoutDetail = Workout & {
    exercises: (WorkoutExercise & { sets: WorkoutSet[] })[];
};

// a past set of one exercise, with the workout it was in. for personal records
export type HistorySet = Pick<WorkoutSet, 'id' | 'weight_kg' | 'reps' | 'rir' | 'logged_at'> & {
    exercise_id: ExerciseId;
    workout_id: string;
};

export type NewSet = Pick<WorkoutSet, 'set_index' | 'weight_kg' | 'reps' | 'rir'>;

export type WorkoutService = {
    listRecent(limit?: number): Promise<Workout[]>;
    get(id: string): Promise<WorkoutDetail | null>;
    start(name: string): Promise<Workout>;
    finish(id: string, durationMinutes: number, rpe: number | null): Promise<void>;
    discard(id: string): Promise<void>;
    addExercise(workoutId: string, exerciseId: ExerciseId): Promise<WorkoutExercise>;
    removeExercise(workoutExerciseId: string): Promise<void>;
    logSet(workoutExerciseId: string, set: NewSet): Promise<WorkoutSet>;
    removeSet(setId: string): Promise<void>;
    /** Every non-deleted set of these exercises, across all of the user's workouts, oldest first. */
    setHistory(exerciseIds: ExerciseId[]): Promise<HistorySet[]>;
};
