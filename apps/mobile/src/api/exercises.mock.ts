import { EXERCISE_PAGE_SIZE, exerciseGroup } from '@/lib/training';
import { exercisesFixture } from '@/mocks/exercises';
import type { ExerciseService } from '@/types/exercise';

export const mockExercises: ExerciseService = {
    async browse({ query, group }, offset) {
        const q = query.trim().toLowerCase();
        const matches = exercisesFixture
            .filter((e) => e.name.includes(q) && (group === null || exerciseGroup(e) === group))
            .sort((a, b) => a.name.localeCompare(b.name));
        return { items: matches.slice(offset, offset + EXERCISE_PAGE_SIZE), total: matches.length };
    },

    async byNames(names) {
        return exercisesFixture.filter((e) => names.includes(e.name));
    },

    async get(id) {
        return exercisesFixture.find((e) => e.id === id) ?? null;
    },
};
