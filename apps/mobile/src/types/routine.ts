import type { ExerciseId, IsoDate } from './api';

// one exercise in a routine with its targets. what starting the routine copies into the workout
export interface RoutineExercise {
    exercise_id: ExerciseId;
    exercise_name: string;
    // from the catalog, for the icon and to tell lifts from cardio
    category: string | null;
    equipment: string[];
    primary_muscles: string[];
    target_sets: number;
    reps_min: number;
    reps_max: number;
    rest_seconds: number;
}

// a named workout day the user built. weekdays: 0 = Monday ... 6 = Sunday, empty = unscheduled
export interface Routine {
    id: string;
    name: string;
    weekdays: number[];
    position: number;
    exercises: RoutineExercise[];
}

// what the builder edits and saves. id null for a routine that isn't saved yet
export type RoutineDraft = Pick<Routine, 'name' | 'weekdays' | 'exercises'> & { id: string | null };

export type StartedRoutine = { workoutId: string; workoutExerciseId: string };

export type RoutineService = {
    // not archived, in the user's order
    list(): Promise<Routine[]>;
    get(id: string): Promise<Routine | null>;
    // creates or replaces the routine and its exercise list, returns its id
    save(draft: RoutineDraft): Promise<string>;
    archive(id: string): Promise<void>;
    // adds the routine's exercises to the day's unfinished workout, or starts one
    start(id: string, date: IsoDate): Promise<StartedRoutine>;
};
