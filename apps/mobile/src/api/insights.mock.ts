import { addDays } from '@/lib/dates';
import type { InsightsInput, InsightsService } from '@/types/insights';

// A plausible fortnight for mock mode, relative to the report's last day.
export function sampleInsights(end: string): InsightsInput {
  const day = (n: number) => addDays(end, n);
  const range = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => from + i);
  return {
    weighIns: range(-30, 0).map((n) => ({
      date: day(n),
      weight_kg: Math.round((80.5 - n * 0.04 + (n % 3 === 0 ? 0.3 : -0.1)) * 10) / 10,
    })),
    foods: range(-6, 0)
      .filter((n) => n !== -4)
      .flatMap((n) => [
        { date: day(n), kcal: 1350 + Math.abs(n % 2) * 260, protein_g: 85 + Math.abs(n % 3) * 15 },
        { date: day(n), kcal: 780, protein_g: 48 },
      ]),
    targets: [{ effective_date: day(-20), kcal: 2300, protein_g: 160 }],
    sets: [
      ...[-12, -9].flatMap((n) => [
        { date: day(n), exercise: 'Back squat', weight_kg: 100, reps: 5, rir: 2 },
        { date: day(n), exercise: 'Bench press', weight_kg: 72.5, reps: 6, rir: 2 },
      ]),
      ...[-5, -2].flatMap((n) => [
        { date: day(n), exercise: 'Back squat', weight_kg: 102.5, reps: 5, rir: 2 },
        { date: day(n), exercise: 'Back squat', weight_kg: 102.5, reps: 5, rir: 1 },
        { date: day(n), exercise: 'Bench press', weight_kg: 72.5, reps: 6, rir: 1 },
        { date: day(n), exercise: 'Romanian deadlift', weight_kg: 90, reps: 8, rir: 2 },
      ]),
    ],
    nutrients: range(-6, 0).flatMap((n) => [
      { date: day(n), code: 'fiber', amount: 21 },
      { date: day(n), code: 'magnesium', amount: 215 },
      { date: day(n), code: 'vitamin_d', amount: 4 },
      { date: day(n), code: 'iron', amount: 14 },
    ]),
    dailyValues: [
      { code: 'fiber', rda: 28 },
      { code: 'magnesium', rda: 420 },
      { code: 'vitamin_d', rda: 20 },
      { code: 'iron', rda: 18 },
    ],
  };
}

export const mockInsightsService: InsightsService = {
  async load(end) {
    return sampleInsights(end);
  },
};
