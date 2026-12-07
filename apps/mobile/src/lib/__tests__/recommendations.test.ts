import { isPlainExercise, pickRecommended, rankForRecommendation } from '@/lib/training';
import type { Exercise } from '@/types/exercise';

function exercise(name: string, equipment: string[], compound = true, primary = ['chest']): Exercise {
    return {
        id: name,
        name,
        category: 'strength',
        equipment,
        primary_muscles: primary,
        secondary_muscles: [],
        movement_pattern: null,
        is_compound: compound,
        instructions: null,
    } as Exercise;
}

const bench = exercise('barbell bench press', ['barbell']);
const dbBench = exercise('dumbbell bench press', ['dumbbell']);
const pushUp = exercise('push-up', ['body_weight']);
const archer = exercise('archer push up', ['body_weight']);
const astride = exercise('astride jumps (male)', ['body_weight']);
const fly = exercise('cable fly', ['cable'], false);

describe('isPlainExercise', () => {
    it('drops catalog duplicates and oddities', () => {
        expect(isPlainExercise('barbell bench press')).toBe(true);
        expect(isPlainExercise('astride jumps (male)')).toBe(false);
        expect(isPlainExercise('barbell full squat (side pov)')).toBe(false);
        expect(isPlainExercise('push-up v. 2')).toBe(false);
    });
});

describe('rankForRecommendation', () => {
    it('puts the staples first in their listed order, then plain compound lifts', () => {
        // the browse page comes back alphabetically, niche variations first
        const ranked = rankForRecommendation('push', [pushUp, dbBench, bench], [archer, astride, fly, bench]);
        expect(ranked.map((e) => e.name)).toEqual([
            'barbell bench press',
            'dumbbell bench press',
            'push-up',
            'archer push up',
            'cable fly',
        ]);
    });

    it('a full gym gets the barbell bench, a home gym with dumbbells the dumbbell bench', () => {
        const ranked = rankForRecommendation('push', [bench, dbBench, pushUp], [archer]);
        const full = { equipment: ['body_weight', 'barbell', 'dumbbell', 'cable'], excluded_muscles: [] };
        const home = { equipment: ['body_weight', 'dumbbell'], excluded_muscles: [] };
        const bodyweight = { equipment: ['body_weight'], excluded_muscles: [] };
        expect(pickRecommended(ranked, full, [], 1)[0]!.name).toBe('barbell bench press');
        expect(pickRecommended(ranked, home, [], 1)[0]!.name).toBe('dumbbell bench press');
        expect(pickRecommended(ranked, bodyweight, [], 1)[0]!.name).toBe('push-up');
    });

    it('skips what is already in today and areas to avoid', () => {
        const ranked = rankForRecommendation('push', [bench, dbBench], []);
        const prefs = { equipment: ['barbell', 'dumbbell'], excluded_muscles: [] };
        expect(pickRecommended(ranked, prefs, [bench.id], 1)[0]!.name).toBe('dumbbell bench press');
        expect(pickRecommended(ranked, { ...prefs, excluded_muscles: ['chest'] }, [], 1)).toEqual([]);
    });
});
