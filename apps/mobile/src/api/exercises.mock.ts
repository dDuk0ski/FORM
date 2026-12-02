import { exercisesFixture } from '@/mocks/exercises';
import type { ExerciseService } from '@/types/exercise';

const LIMIT = 25;

export const mockExercises: ExerciseService = {
    async search(query) {
        const q = query.trim().toLowerCase();
        return exercisesFixture.filter((e) => e.name.includes(q)).slice(0, LIMIT);
    },

    async get(id) {
        return exercisesFixture.find((e) => e.id === id) ?? null;
    },
};
