import { addDays, parseLocalDate } from '@/lib/dates';
import type { InsightsInput, InsightsService } from '@/types/insights';

import { mockWorkouts } from './workouts.mock';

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

/**
 * Eight weeks of plausible training ending `today`: three sessions a week (Mon, Wed, Fri) of
 * squat, bench and Romanian deadlift, loads creeping up, with a fresh squat best this week.
 */
export function sampleTraining(today: string): InsightsInput['sets'] {
  const out: InsightsInput['sets'] = [];
  for (let n = 55; n >= 1; n -= 1) {
    const date = addDays(today, -n);
    const weekday = parseLocalDate(date).getDay();
    if (weekday !== 1 && weekday !== 3 && weekday !== 5) continue;
    const week = Math.floor((55 - n) / 7);
    const lifts: [string, number, number][] = [
      ['barbell full squat', 95 + week * 1.25 + (n <= 6 ? 2.5 : 0), 5],
      ['barbell bench press', 70 + Math.floor(week / 2) * 1.25, 6],
      ['barbell romanian deadlift', 85 + week * 1.25, 8],
    ];
    for (const [exercise, weight, reps] of lifts) {
      for (let set = 0; set < 3; set += 1) {
        out.push({ date, exercise, weight_kg: weight, reps, rir: set === 2 ? 1 : 2 });
      }
    }
  }
  return out;
}

/** Sets from workouts logged on this device in this session (the mock keeps them in memory). */
async function loggedSets(): Promise<InsightsInput['sets']> {
  const recent = await mockWorkouts.listRecent(1000);
  const details = await Promise.all(recent.map((w) => mockWorkouts.get(w.id)));
  return details.flatMap((w) =>
    !w?.date
      ? []
      : w.exercises.flatMap((e) =>
          e.sets.map((s) => ({
            date: w.date!,
            exercise: e.exercise_name,
            weight_kg: s.weight_kg,
            reps: s.reps,
            rir: s.rir,
          })),
        ),
  );
}

export const mockInsightsService: InsightsService = {
  async load(end) {
    return sampleInsights(end);
  },
  async training(from, to) {
    const all = [...sampleTraining(to), ...(await loggedSets())];
    return all.filter((s) => s.date >= from && s.date <= to);
  },
};
