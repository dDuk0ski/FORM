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

export type ExerciseService = {
    search(query: string): Promise<Exercise[]>;
    get(id: ExerciseId): Promise<Exercise | null>;
};
