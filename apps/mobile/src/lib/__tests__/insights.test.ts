import { e1rm, reportHeadlines, trendWeights, weeklyReport } from '@/lib/insights';
import type { InsightsInput } from '@/types/insights';

const END = '2026-12-03';
const day = (n: number) => {
  const d = new Date(2026, 11, 3 + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const empty: InsightsInput = {
  weighIns: [],
  foods: [],
  targets: [],
  sets: [],
  nutrients: [],
  dailyValues: [],
};

it('e1RM follows the spec formula', () => {
  expect(e1rm(100, 5, 2)).toBeCloseTo(123.33, 2);
  expect(e1rm(100, 5, null)).toBeCloseTo(116.67, 2);
});

it('smooths weight with factor 0.1', () => {
  const trend = trendWeights([
    { date: day(-1), weight_kg: 80 },
    { date: day(-2), weight_kg: 82 },
  ]);
  expect(trend.map((t) => t.trend)).toEqual([82, 81.8]);
});

it('reports the week ending on the given day', () => {
  const input: InsightsInput = {
    ...empty,
    weighIns: [
      { date: day(-10), weight_kg: 82 },
      { date: day(-3), weight_kg: 80 },
      { date: day(0), weight_kg: 80 },
    ],
    targets: [{ effective_date: day(-30), kcal: 2000, protein_g: 150 }],
    foods: [
      { date: day(0), kcal: 1950, protein_g: 140 }, // on target, protein hit
      { date: day(-1), kcal: 1500, protein_g: 100 }, // under on both
      { date: day(-2), kcal: 1200, protein_g: 80 },
      { date: day(-2), kcal: 900, protein_g: 60 }, // same day: 2100 / 140
      { date: day(-9), kcal: 5000, protein_g: 0 }, // last week, ignored
    ],
  };
  const report = weeklyReport(input, END);
  expect(report.start).toBe(day(-6));
  expect(report.weight).toEqual({ from: 82, to: 81.6, change: -0.4, weighIns: 2 });
  expect(report.calories).toEqual({ daysLogged: 3, average: 1850, target: 2000, onTargetDays: 2 });
  expect(report.protein).toEqual({ daysLogged: 3, average: 127, target: 150, hitDays: 2 });
  expect(reportHeadlines(report, (kg) => `${kg} kg`)).toEqual([
    'Your trend weight fell 0.4 kg.',
    'Calories on target 2 of 3 logged days; protein hit on 2.',
  ]);
});

it('compares the best e1RM per lift with the week before', () => {
  const input: InsightsInput = {
    ...empty,
    sets: [
      { date: day(-1), exercise: 'Squat', weight_kg: 100, reps: 5, rir: 1 },
      { date: day(-1), exercise: 'Squat', weight_kg: 105, reps: 5, rir: 0 },
      { date: day(-8), exercise: 'Squat', weight_kg: 100, reps: 5, rir: 0 },
      { date: day(-2), exercise: 'Bench press', weight_kg: 70, reps: 8, rir: 2 },
    ],
  };
  const { strength } = weeklyReport(input, END);
  expect(strength).toEqual([
    { exercise: 'Squat', best: 122.5, previous: 116.7, changePct: 5 },
    { exercise: 'Bench press', best: 93.3, previous: null, changePct: null },
  ]);
  expect(reportHeadlines(weeklyReport(input, END), String)).toContain('Stronger on Squat.');
});

it('flags nutrients averaging low over logged days, ignoring unknown values', () => {
  const rows = [0, -1, -2].flatMap((n) => [
    { date: day(n), code: 'magnesium', amount: 230 },
    { date: day(n), code: 'iron', amount: 20 },
    { date: day(n), code: 'vitamin_d', amount: null },
  ]);
  const report = weeklyReport(
    {
      ...empty,
      nutrients: rows,
      dailyValues: [
        { code: 'magnesium', rda: 420 },
        { code: 'iron', rda: 18 },
        { code: 'vitamin_d', rda: 20 },
      ],
    },
    END,
  );
  expect(report.lowNutrients).toEqual([{ code: 'magnesium', pct: 55 }]);
});

it('an empty week has no weight and says nothing was logged', () => {
  const report = weeklyReport(empty, END);
  expect(report.weight).toBeNull();
  expect(report.strength).toEqual([]);
  expect(reportHeadlines(report, String)).toEqual(['No food logged this week.']);
});
