import type { SupabaseClient } from '@supabase/supabase-js';

import { addDays } from '@/lib/dates';
import { WEEK_DAYS } from '@/lib/insights';
import type { InsightsInput, InsightsService } from '@/types/insights';
import { MICRONUTRIENTS } from '@/types/nutrients';

const num = (v: unknown): number | null => {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

type WorkoutRow = {
  date: string | null;
  workout_exercises:
    | {
        exercises: { name: string } | null;
        workout_sets: {
          weight_kg: unknown;
          reps: number;
          rir: unknown;
          deleted_at: string | null;
        }[];
      }[]
    | null;
};

function toSets(rows: unknown): InsightsInput['sets'] {
  return ((rows ?? []) as WorkoutRow[]).flatMap((w) =>
    !w.date
      ? []
      : (w.workout_exercises ?? []).flatMap((e) =>
          e.workout_sets
            .filter((s) => !s.deleted_at)
            .map((s) => ({
              date: w.date!,
              exercise: e.exercises?.name ?? 'Exercise',
              weight_kg: num(s.weight_kg) ?? 0,
              reps: s.reps,
              rir: num(s.rir),
            })),
        ),
  );
}

const WORKOUT_SETS =
  'date, workout_exercises(exercises(name), workout_sets(weight_kg, reps, rir, deleted_at))';

// Reads the user's own rows (RLS) for the report week and the week before it. Weigh-ins go back
// 90 days so the smoothed trend has settled by the start of the week.
export function createSupabaseInsightsService(
  client: Pick<SupabaseClient, 'from'>,
): InsightsService {
  return {
    async load(end) {
      const start = addDays(end, -(WEEK_DAYS - 1));
      const twoWeeks = addDays(end, -(2 * WEEK_DAYS - 1));
      const codes = [...MICRONUTRIENTS];
      const [weighIns, foods, targets, workouts, nutrients, refs] = await Promise.all([
        client
          .from('body_metrics')
          .select('date, weight_kg')
          .gte('date', addDays(end, -90))
          .lte('date', end),
        client
          .from('food_log_entries')
          .select('local_date, kcal, protein_g')
          .gte('local_date', start)
          .lte('local_date', end),
        client
          .from('targets')
          .select('effective_date, kcal, protein_g')
          .lte('effective_date', end)
          .order('effective_date', { ascending: false })
          .limit(30),
        client.from('workouts').select(WORKOUT_SETS).gte('date', twoWeeks).lte('date', end),
        client
          .from('food_log_nutrients')
          .select('local_date, code, amount')
          .gte('local_date', start)
          .lte('local_date', end)
          .in('code', codes),
        client.from('nutrients').select('code, rda').in('code', codes),
      ]);
      const failed = [weighIns, foods, targets, workouts, nutrients, refs].find((r) => r.error);
      if (failed) {
        throw new Error('Your weekly report could not be loaded.');
      }
      return {
        weighIns: (weighIns.data ?? []).flatMap((r) => {
          const w = num(r.weight_kg);
          return w === null ? [] : [{ date: r.date as string, weight_kg: w }];
        }),
        foods: (foods.data ?? []).map((r) => ({
          date: r.local_date as string,
          kcal: num(r.kcal),
          protein_g: num(r.protein_g),
        })),
        targets: (targets.data ?? []).map((r) => ({
          effective_date: r.effective_date as string,
          kcal: num(r.kcal) ?? 0,
          protein_g: num(r.protein_g) ?? 0,
        })),
        sets: toSets(workouts.data),
        nutrients: (nutrients.data ?? []).map((r) => ({
          date: r.local_date as string,
          code: r.code as string,
          amount: num(r.amount),
        })),
        dailyValues: (refs.data ?? []).map((r) => ({ code: r.code as string, rda: num(r.rda) })),
      };
    },
    async training(from, to) {
      const { data, error } = await client
        .from('workouts')
        .select(WORKOUT_SETS)
        .gte('date', from)
        .lte('date', to);
      if (error) {
        throw new Error('Your training history could not be loaded.');
      }
      return toSets(data);
    },
  };
}
