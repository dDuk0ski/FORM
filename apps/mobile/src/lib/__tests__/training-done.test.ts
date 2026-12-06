import { DEFAULT_SETS, hasAnySet, isExerciseDone, workoutSummary } from '@/lib/training';
import type { WorkoutDetail } from '@/types/workout';

const set = { id: 's', logged_at: '2026-12-06T15:00:00.000Z' };

function exercise(sets: number, prescribed: number | null = 3) {
    return { sets: Array.from({ length: sets }, () => set), prescribed_sets: prescribed, muscles: ['quads'] };
}

function workout(...exercises: ReturnType<typeof exercise>[]): WorkoutDetail {
    return { duration_minutes: null, exercises } as unknown as WorkoutDetail;
}

describe('isExerciseDone', () => {
    it('is not done after the first of three sets', () => {
        expect(isExerciseDone(exercise(1))).toBe(false);
        expect(isExerciseDone(exercise(3))).toBe(true);
    });

    it('falls back to the default set count when the plan has none', () => {
        expect(isExerciseDone(exercise(DEFAULT_SETS - 1, null))).toBe(false);
        expect(isExerciseDone(exercise(DEFAULT_SETS, null))).toBe(true);
    });
});

describe('hasAnySet', () => {
    it('lets a workout finish with skipped exercises once something is logged', () => {
        expect(hasAnySet(workout(exercise(0), exercise(0)))).toBe(false);
        expect(hasAnySet(workout(exercise(1), exercise(0)))).toBe(true);
    });
});

describe('workoutSummary', () => {
    it('counts only finished exercises as done', () => {
        expect(workoutSummary(workout(exercise(3), exercise(1)))).toMatch(/1 of 2 done\./);
    });
});
