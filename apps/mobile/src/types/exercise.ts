import type { ExerciseId } from './api';

// one row of the exercises catalog. names are lowercase in the db ("barbell bench press")
export interface Exercise {
    id: ExerciseId;
    name: string;
    category: string | null;
    equipment: string[];
    primary_muscles: string[];
    secondary_muscles: string[];
    movement_pattern: string | null;
    is_compound: boolean | null;
    instructions: string | null;
}

export type ExerciseGroup = 'push' | 'pull' | 'legs' | 'cardio';

export type ExerciseFilter = { query: string; group: ExerciseGroup | null };

// one page of results plus how many match in total
export type ExercisePage = { items: Exercise[]; total: number };

export type ExerciseService = {
    browse(filter: ExerciseFilter, offset: number): Promise<ExercisePage>;
    get(id: ExerciseId): Promise<Exercise | null>;
    /** Exercises with exactly these catalog names (any order; unknown names are skipped). */
    byNames(names: string[]): Promise<Exercise[]>;
};
