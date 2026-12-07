import { supabaseWorkouts } from '@/api/workouts.supabase';

// A fake Supabase client: records each update and answers with no error. No network.
const updates: { table: string; values: Record<string, unknown>; eq: unknown[] }[] = [];

jest.mock('@/api/supabase', () => ({
  supabase: {
    from: (table: string) => ({
      update: (values: Record<string, unknown>) => ({
        eq: (...eq: unknown[]) => {
          updates.push({ table, values, eq });
          return Promise.resolve({ error: null });
        },
      }),
    }),
  },
}));

beforeEach(() => {
  updates.length = 0;
});

describe('Supabase WorkoutService: finish', () => {
  it('saves the duration and the session RPE', async () => {
    await supabaseWorkouts.finish('w1', 45, 7);
    expect(updates).toEqual([
      { table: 'workouts', values: { duration_minutes: 45, session_rpe: 7 }, eq: ['id', 'w1'] },
    ]);
  });

  it('saves an unrated or out-of-range RPE as not rated', async () => {
    await supabaseWorkouts.finish('w1', 45, null);
    await supabaseWorkouts.finish('w1', 45, 0);
    await supabaseWorkouts.finish('w1', 45, 11);
    expect(updates.map((u) => u.values.session_rpe)).toEqual([null, null, null]);
  });
});
