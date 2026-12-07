import { exercisesFixture } from '@/mocks/exercises';
import type { Exercise } from '@/types/exercise';

import {
    LIMITS,
    ROUTINE_DEFAULTS,
    ROUTINE_TEMPLATES,
    draftError,
    draftFromTemplate,
    duplicateDraft,
    emptyDraft,
    moveExercise,
    prescriptionFrom,
    removeAt,
    restLabel,
    routineExerciseFrom,
    targetLabel,
    toggleExercise,
    toggleWeekday,
    weekdayOf,
    weekdaysLabel,
    withRepsMax,
    withRepsMin,
    withRest,
    withSets,
} from '../routines';

const byName = (name: string) => exercisesFixture.find((e) => e.name === name) as Exercise;
const bench = byName('barbell bench press');
const squat = byName('barbell full squat');
const run = byName('run');

describe('routine defaults', () => {
    it('gives a lift 3 × 8–12 with 90 s rest', () => {
        const e = routineExerciseFrom(bench);
        expect(e).toMatchObject({ exercise_id: bench.id, exercise_name: bench.name, ...ROUTINE_DEFAULTS });
        expect(targetLabel(e)).toBe('3 × 8–12');
    });

    it('gives cardio one set and no rest, since the logger only marks it done', () => {
        const e = routineExerciseFrom(run);
        expect(e.target_sets).toBe(1);
        expect(e.rest_seconds).toBe(0);
        expect(targetLabel(e)).toBe('1 set');
    });

    it('lets explicit targets win over the defaults', () => {
        expect(routineExerciseFrom(bench, { target_sets: 5, reps_min: 5, reps_max: 5 })).toMatchObject({
            target_sets: 5,
            reps_min: 5,
            reps_max: 5,
            rest_seconds: 90,
        });
        expect(targetLabel(routineExerciseFrom(bench, { target_sets: 5, reps_min: 5, reps_max: 5 }))).toBe('5 × 5');
    });
});

describe('editing the exercise list', () => {
    it('adds a picked exercise at the end and removes it when picked again', () => {
        const one = toggleExercise([], bench);
        const two = toggleExercise(one, squat);
        expect(two.map((e) => e.exercise_id)).toEqual([bench.id, squat.id]);
        expect(toggleExercise(two, bench).map((e) => e.exercise_id)).toEqual([squat.id]);
    });

    it('moves up and down, and ignores moves off either end', () => {
        const list = ['a', 'b', 'c'];
        expect(moveExercise(list, 1, -1)).toEqual(['b', 'a', 'c']);
        expect(moveExercise(list, 1, 1)).toEqual(['a', 'c', 'b']);
        expect(moveExercise(list, 0, -1)).toBe(list);
        expect(moveExercise(list, 2, 1)).toBe(list);
        expect(list).toEqual(['a', 'b', 'c']);
    });

    it('removes by position', () => {
        expect(removeAt(['a', 'b', 'c'], 1)).toEqual(['a', 'c']);
    });
});

describe('targets', () => {
    const base = routineExerciseFrom(bench);

    it('keeps sets within limits', () => {
        expect(withSets(base, 0).target_sets).toBe(LIMITS.sets.min);
        expect(withSets(base, 99).target_sets).toBe(LIMITS.sets.max);
        expect(withSets(base, 4).target_sets).toBe(4);
    });

    it('drags the other end of the rep range along so min never passes max', () => {
        expect(withRepsMin(base, 13)).toMatchObject({ reps_min: 13, reps_max: 13 });
        expect(withRepsMax(base, 6)).toMatchObject({ reps_min: 6, reps_max: 6 });
        expect(withRepsMin(base, 0).reps_min).toBe(LIMITS.reps.min);
        expect(withRepsMax(base, 500).reps_max).toBe(LIMITS.reps.max);
    });

    it('rounds rest to 15 s steps between none and 5 min', () => {
        expect(withRest(base, 100).rest_seconds).toBe(105);
        expect(withRest(base, -15).rest_seconds).toBe(0);
        expect(withRest(base, 900).rest_seconds).toBe(300);
    });

    it('labels rest', () => {
        expect(restLabel(0)).toBe('No rest');
        expect(restLabel(45)).toBe('45 s');
        expect(restLabel(90)).toBe('1:30');
        expect(restLabel(180)).toBe('3:00');
    });
});

describe('schedule', () => {
    it('toggles weekdays and keeps them in order', () => {
        expect(toggleWeekday([3], 0)).toEqual([0, 3]);
        expect(toggleWeekday([0, 3], 3)).toEqual([0]);
    });

    it('labels the days, or nothing when unscheduled', () => {
        expect(weekdaysLabel([])).toBe('');
        expect(weekdaysLabel([3, 0])).toBe('Mon · Thu');
        expect(weekdaysLabel([0, 1, 2, 3, 4, 5, 6])).toBe('Every day');
    });

    it('counts weekdays from Monday', () => {
        expect(weekdayOf(new Date(2026, 11, 7))).toBe(0); // a Monday
        expect(weekdayOf(new Date(2026, 11, 6))).toBe(6); // a Sunday
    });
});

describe('saving', () => {
    it('needs a name and at least one exercise', () => {
        expect(draftError(emptyDraft())).toBe('Give it a name');
        expect(draftError({ ...emptyDraft(), name: '   ' })).toBe('Give it a name');
        expect(draftError({ ...emptyDraft(), name: 'x'.repeat(61) })).toMatch(/name/);
        expect(draftError({ ...emptyDraft(), name: 'Push' })).toBe('Add at least one exercise');
        expect(draftError({ ...emptyDraft(), name: 'Push', exercises: [routineExerciseFrom(bench)] })).toBeNull();
    });

    it('duplicates everything but the id, with a name that still fits', () => {
        const original = { id: 'r-1', name: 'Push', weekdays: [0], exercises: [routineExerciseFrom(bench)] };
        const copy = duplicateDraft(original);
        expect(copy).toEqual({ ...original, id: null, name: 'Push copy' });
        copy.exercises[0]!.target_sets = 9;
        copy.weekdays.push(4);
        expect(original.exercises[0]!.target_sets).toBe(3);
        expect(original.weekdays).toEqual([0]);
        expect(duplicateDraft({ ...original, name: 'y'.repeat(60) }).name).toHaveLength(LIMITS.name);
    });
});

describe('starting a routine', () => {
    it('copies the targets into the workout prescription', () => {
        const e = routineExerciseFrom(bench, { target_sets: 4, reps_min: 6, reps_max: 10, rest_seconds: 150 });
        expect(prescriptionFrom(e)).toEqual({
            prescribed_sets: 4,
            prescribed_reps_min: 6,
            prescribed_reps_max: 10,
            rest_seconds: 150,
        });
    });
});

describe('templates', () => {
    it('offers push, pull and legs, five exercises each', () => {
        expect(ROUTINE_TEMPLATES.map((t) => t.name)).toEqual(['Push', 'Pull', 'Legs']);
        for (const t of ROUTINE_TEMPLATES) {
            expect(t.exercises).toHaveLength(5);
            for (const e of t.exercises) expect(e.reps[0]).toBeLessThanOrEqual(e.reps[1]);
        }
    });

    it('builds a draft in template order with the template targets', () => {
        const draft = draftFromTemplate(ROUTINE_TEMPLATES[0]!, exercisesFixture);
        expect(draft.id).toBeNull();
        expect(draft.name).toBe('Push');
        expect(draft.exercises.map((e) => e.exercise_name)).toEqual(ROUTINE_TEMPLATES[0]!.exercises.map((e) => e.name));
        expect(draft.exercises[0]).toMatchObject({ target_sets: 4, reps_min: 6, reps_max: 10, rest_seconds: 150 });
        expect(draftError(draft)).toBeNull();
    });

    it('skips names the catalog does not have', () => {
        const draft = draftFromTemplate(ROUTINE_TEMPLATES[2]!, [squat]);
        expect(draft.exercises.map((e) => e.exercise_id)).toEqual([squat.id]);
    });
});
