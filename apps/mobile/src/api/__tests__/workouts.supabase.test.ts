import { supabaseWorkouts } from '../workouts.supabase';

// A fake query builder in place of the Supabase client: records the calls, no network.
const mockSteps: [string, unknown[]][] = [];
let mockResponse: { data: unknown; error: { message: string } | null } = { data: [], error: null };

jest.mock('../supabase', () => {
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'in', 'is', 'order']) {
    builder[method] = (...args: unknown[]) => {
      mockSteps.push([method, args]);
      return builder;
    };
  }
  builder.then = (resolve: (r: unknown) => unknown) => Promise.resolve(mockResponse).then(resolve);
  return {
    supabase: {
      from: (table: string) => {
        mockSteps.push(['from', [table]]);
        return builder;
      },
    },
  };
});


beforeEach(() => {
  mockSteps.length = 0;
});

describe('setHistory', () => {
  it('reads live sets of the exercises oldest first and flattens the join', async () => {
    mockResponse = {
      data: [
        { id: 's1', weight_kg: '100.00', reps: 5, rir: null, logged_at: '2026-12-01T10:00:00Z', workout_exercises: { exercise_id: 'ex-squat', workout_id: 'w1' } },
        { id: 's2', weight_kg: 105, reps: 5, rir: '1', logged_at: '2026-12-05T10:00:00Z', workout_exercises: { exercise_id: 'ex-squat', workout_id: 'w2' } },
      ],
      error: null,
    };
    const history = await supabaseWorkouts.setHistory(['ex-squat']);
    expect(mockSteps).toEqual([
      ['from', ['workout_sets']],
      ['select', ['id, weight_kg, reps, rir, logged_at, workout_exercises!inner(exercise_id, workout_id)']],
      ['in', ['workout_exercises.exercise_id', ['ex-squat']]],
      ['is', ['deleted_at', null]],
      ['order', ['logged_at', { ascending: true }]],
    ]);
    expect(history).toEqual([
      { id: 's1', weight_kg: 100, reps: 5, rir: null, logged_at: '2026-12-01T10:00:00Z', exercise_id: 'ex-squat', workout_id: 'w1' },
      { id: 's2', weight_kg: 105, reps: 5, rir: 1, logged_at: '2026-12-05T10:00:00Z', exercise_id: 'ex-squat', workout_id: 'w2' },
    ]);
  });

  it('skips the query with no exercises, and gives a plain error on failure', async () => {
    expect(await supabaseWorkouts.setHistory([])).toEqual([]);
    expect(mockSteps).toEqual([]);
    mockResponse = { data: null, error: { message: 'raw' } };
    await expect(supabaseWorkouts.setHistory(['ex-squat'])).rejects.toThrow('Couldn’t load your past sets');
  });
});
