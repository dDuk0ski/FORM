import { addDays } from '@/lib/dates';
import type { IsoDate } from '@/types/api';
import type { InsightsInput, WeeklyReport } from '@/types/insights';

// The weekly report. Rules, each from the spec or the same as GET /today:
// - Weight: trend weight is an exponentially smoothed series over weigh-ins (factor 0.1); the
//   change is the trend at the end of the week minus the trend just before it.
// - Calories: a logged day is on target within 10% of that day's target.
// - Protein: a logged day hits it at 90% of the target or more.
// - Strength: e1RM = weight × (1 + (reps + rir) / 30), best per exercise this week against the
//   week before; the four exercises with the most sets this week.
// - Nutrients: 7-day average over logged days under 67% of the daily value, with at least 3
//   logged days; unknown values are left out, never counted as zero.

export const WEEK_DAYS = 7;
const SMOOTHING = 0.1;
const CALORIE_BAND = 0.1;
const PROTEIN_HIT = 0.9;
const LOW_PCT = 67;
const MIN_LOGGED_DAYS = 3;
const MAX_LIFTS = 4;

export function e1rm(weightKg: number, reps: number, rir: number | null): number {
  return weightKg * (1 + (reps + (rir ?? 0)) / 30);
}

/** Smoothed trend weight after each weigh-in, oldest first. */
export function trendWeights(
  weighIns: InsightsInput['weighIns'],
): { date: IsoDate; trend: number }[] {
  const sorted = [...weighIns].sort((a, b) => a.date.localeCompare(b.date));
  let trend: number | null = null;
  return sorted.map(({ date, weight_kg }) => {
    trend = trend === null ? weight_kg : trend + SMOOTHING * (weight_kg - trend);
    return { date, trend };
  });
}

function targetOn(targets: InsightsInput['targets'], day: IsoDate) {
  return [...targets]
    .filter((t) => t.effective_date <= day)
    .sort((a, b) => b.effective_date.localeCompare(a.effective_date))[0];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function weeklyReport(input: InsightsInput, end: IsoDate): WeeklyReport {
  const start = addDays(end, -(WEEK_DAYS - 1));
  const inWeek = (d: IsoDate) => d >= start && d <= end;
  const prevStart = addDays(start, -WEEK_DAYS);
  const inPrev = (d: IsoDate) => d >= prevStart && d < start;

  // Weight
  const trend = trendWeights(input.weighIns.filter((w) => w.date <= end));
  const before = [...trend].reverse().find((t) => t.date < start);
  const last = trend[trend.length - 1];
  const weighIns = input.weighIns.filter((w) => inWeek(w.date)).length;
  const weight =
    last && inWeek(last.date) && before
      ? {
          from: round1(before.trend),
          to: round1(last.trend),
          change: round1(last.trend - before.trend),
          weighIns,
        }
      : null;

  // Calories and protein, per logged day
  const days = new Map<IsoDate, { kcal: number; protein: number }>();
  for (const food of input.foods.filter((f) => inWeek(f.date))) {
    const day = days.get(food.date) ?? { kcal: 0, protein: 0 };
    day.kcal += food.kcal ?? 0;
    day.protein += food.protein_g ?? 0;
    days.set(food.date, day);
  }
  let onTarget = 0;
  let hit = 0;
  let targetKcal = 0;
  let targetProtein = 0;
  let withTarget = 0;
  for (const [date, day] of days) {
    const target = targetOn(input.targets, date);
    if (!target) continue;
    withTarget += 1;
    targetKcal += target.kcal;
    targetProtein += target.protein_g;
    if (Math.abs(day.kcal - target.kcal) <= CALORIE_BAND * target.kcal) onTarget += 1;
    if (day.protein >= PROTEIN_HIT * target.protein_g) hit += 1;
  }
  const logged = days.size;
  const sum = (pick: (d: { kcal: number; protein: number }) => number) =>
    [...days.values()].reduce((total, d) => total + pick(d), 0);

  // Strength
  const best = (rows: InsightsInput['sets']) => {
    const out = new Map<string, number>();
    for (const s of rows) {
      if (s.reps <= 0) continue;
      out.set(s.exercise, Math.max(out.get(s.exercise) ?? 0, e1rm(s.weight_kg, s.reps, s.rir)));
    }
    return out;
  };
  const thisWeek = input.sets.filter((s) => inWeek(s.date));
  const bestNow = best(thisWeek);
  const bestBefore = best(input.sets.filter((s) => inPrev(s.date)));
  const setCounts = new Map<string, number>();
  for (const s of thisWeek) setCounts.set(s.exercise, (setCounts.get(s.exercise) ?? 0) + 1);
  const strength = [...bestNow.entries()]
    .filter(([, value]) => value > 0)
    .sort(
      (a, b) => (setCounts.get(b[0]) ?? 0) - (setCounts.get(a[0]) ?? 0) || a[0].localeCompare(b[0]),
    )
    .slice(0, MAX_LIFTS)
    .map(([exercise, value]) => {
      const previous = bestBefore.get(exercise) ?? null;
      return {
        exercise,
        best: round1(value),
        previous: previous === null ? null : round1(previous),
        changePct: previous ? Math.round(((value - previous) / previous) * 100) : null,
      };
    });

  // Micronutrients
  const nutrientRows = input.nutrients.filter((n) => inWeek(n.date));
  const loggedDays = new Set(nutrientRows.map((n) => n.date)).size;
  const lowNutrients: WeeklyReport['lowNutrients'] = [];
  if (loggedDays >= MIN_LOGGED_DAYS) {
    for (const { code, rda } of input.dailyValues) {
      if (!rda) continue;
      const known = nutrientRows.filter((n) => n.code === code && n.amount !== null);
      if (!known.length) continue;
      const pct = Math.round((100 * known.reduce((t, n) => t + n.amount!, 0)) / loggedDays / rda);
      if (pct < LOW_PCT) lowNutrients.push({ code, pct });
    }
    lowNutrients.sort((a, b) => a.pct - b.pct);
  }

  return {
    start,
    end,
    weight,
    calories: {
      daysLogged: logged,
      average: logged ? Math.round(sum((d) => d.kcal) / logged) : 0,
      target: withTarget ? Math.round(targetKcal / withTarget) : null,
      onTargetDays: onTarget,
    },
    protein: {
      daysLogged: logged,
      average: logged ? Math.round(sum((d) => d.protein) / logged) : 0,
      target: withTarget ? Math.round(targetProtein / withTarget) : null,
      hitDays: hit,
    },
    strength,
    lowNutrients,
  };
}

/** The lines at the top of the report, most important first. */
export function reportHeadlines(
  report: WeeklyReport,
  unitsLabel: (kg: number) => string,
): string[] {
  const lines: string[] = [];
  if (report.weight) {
    const { change } = report.weight;
    lines.push(
      Math.abs(change) < 0.05
        ? 'Your trend weight held steady.'
        : `Your trend weight ${change < 0 ? 'fell' : 'rose'} ${unitsLabel(Math.abs(change))}.`,
    );
  }
  if (report.calories.daysLogged) {
    lines.push(
      `Calories on target ${report.calories.onTargetDays} of ${report.calories.daysLogged} logged days; protein hit on ${report.protein.hitDays}.`,
    );
  } else {
    lines.push('No food logged this week.');
  }
  const up = report.strength.filter((s) => (s.changePct ?? 0) > 0);
  if (up.length) {
    lines.push(`Stronger on ${up.map((s) => s.exercise).join(', ')}.`);
  }
  return lines;
}
