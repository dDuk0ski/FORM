import { e1rm, isRecord, recordLine, recordSetIds, sessionRecords } from '@/lib/records';
import { lbToKg } from '@/lib/training';
import type { HistorySet, WorkoutDetail } from '@/types/workout';

let n = 0;
const hist = (
  workout_id: string,
  weight_kg: number,
  reps: number,
  rir: number | null = null,
  exercise_id = 'squat',
): HistorySet => {
  n += 1;
  return {
    id: `h${n}`,
    workout_id,
    exercise_id,
    weight_kg,
    reps,
    rir,
    logged_at: `2026-12-0${Math.min(9, 1 + Math.floor(n / 10))}T10:${String(n % 60).padStart(2, '0')}:00Z`,
  };
};

describe('e1rm', () => {
  it('uses weight × (1 + (reps + rir) / 30), with no rir counted as 0', () => {
    expect(e1rm({ weight_kg: 100, reps: 5, rir: null })).toBeCloseTo(116.667, 2);
    expect(e1rm({ weight_kg: 100, reps: 5, rir: 2 })).toBeCloseTo(123.333, 2);
  });
});

describe('isRecord', () => {
  it('needs to beat every earlier set', () => {
    const earlier = [hist('w1', 100, 5), hist('w1', 102.5, 3)];
    expect(isRecord({ workout_id: 'w2', weight_kg: 100, reps: 6, rir: null }, earlier)).toBe(true);
    expect(isRecord({ workout_id: 'w2', weight_kg: 100, reps: 5, rir: null }, earlier)).toBe(false); // a tie is not a record
    expect(isRecord({ workout_id: 'w2', weight_kg: 90, reps: 5, rir: null }, earlier)).toBe(false);
  });

  it('counts reps in reserve', () => {
    const earlier = [hist('w1', 100, 5, 0)];
    expect(isRecord({ workout_id: 'w2', weight_kg: 100, reps: 5, rir: 1 }, earlier)).toBe(true);
  });

  it('marks nothing the first time a lift is done', () => {
    expect(isRecord({ workout_id: 'w1', weight_kg: 100, reps: 5, rir: null }, [])).toBe(false);
    // a warm-up then the working set in the first ever session
    expect(isRecord({ workout_id: 'w1', weight_kg: 100, reps: 5, rir: null }, [hist('w1', 60, 8)])).toBe(false);
  });

  it('compares against earlier sets in the same session too', () => {
    const earlier = [hist('w1', 100, 5), hist('w2', 105, 5)];
    expect(isRecord({ workout_id: 'w2', weight_kg: 105, reps: 5, rir: null }, earlier)).toBe(false);
    expect(isRecord({ workout_id: 'w2', weight_kg: 107.5, reps: 5, rir: null }, earlier)).toBe(true);
  });

  it('ignores done markers and unweighted sets', () => {
    const earlier = [hist('w1', 0, 0), hist('w1', 0, 12)];
    expect(isRecord({ workout_id: 'w2', weight_kg: 10, reps: 10, rir: null }, earlier)).toBe(false);
    expect(isRecord({ workout_id: 'w2', weight_kg: 0, reps: 20, rir: null }, [hist('w1', 10, 5)])).toBe(false);
  });
});

describe('recordSetIds', () => {
  it('walks history in time order, per exercise', () => {
    const a = hist('w1', 100, 5);
    const b = hist('w1', 60, 10, null, 'bench');
    const c = hist('w2', 105, 5); // beats a
    const d = hist('w2', 60, 10, null, 'bench'); // ties b
    const e = hist('w2', 107.5, 5); // beats c
    const ids = recordSetIds([e, d, c, b, a]);
    expect([...ids].sort()).toEqual([c.id, e.id].sort());
  });
});

describe('sessionRecords', () => {
  it('lists the best record per exercise in this session', () => {
    const old = hist('w1', 100, 5);
    const first = hist('w2', 102.5, 5);
    const best = hist('w2', 105, 5);
    const bench = hist('w2', 50, 5, null, 'bench');
    const asSet = (h: HistorySet, i: number) => ({ ...h, workout_exercise_id: 'we', set_index: i });
    const workout = {
      id: 'w2',
      name: 'Legs',
      date: '2026-12-06',
      duration_minutes: null,
      exercises: [
        { exercise_id: 'squat', exercise_name: 'barbell squat', sets: [asSet(first, 1), asSet(best, 2)] },
        { exercise_id: 'bench', exercise_name: 'bench press', sets: [asSet(bench, 1)] },
      ],
    } as unknown as WorkoutDetail;
    expect(sessionRecords(workout, [old, first, best, bench])).toEqual([
      { name: 'Barbell squat', weight_kg: 105, reps: 5 },
    ]);
  });
});

describe('recordLine', () => {
  it('reads like the summary line, in lb', () => {
    expect(recordLine({ name: 'Squat', weight_kg: lbToKg(225), reps: 5 })).toBe('Squat · new best 225 × 5');
  });
});
