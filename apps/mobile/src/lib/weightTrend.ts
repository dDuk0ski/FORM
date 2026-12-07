import type { IsoDate } from '@/types/api';
import type { BodyMetric, Units } from '@/types/bodyMetrics';
import type { Goal } from '@/types/setup';

import { addDays, daysBetween } from './dates';
import { trendWeights } from './insights';
import { kgToLb, weightUnitLabel } from './units';

// The weight story on Progress and the Today tile: the smoothed trend (the same series as the
// weekly report, factor 0.1), how far it moved over a window, whether that pace fits the goal,
// and a short projection ahead. Weights stay in kg here; the screen converts once.

export type TrendPoint = { date: IsoDate; raw: number; trend: number };

/** Every weigh-in with the smoothed trend after it, oldest first. Any order in. */
export function trendSeries(rows: readonly BodyMetric[]): TrendPoint[] {
  const raw = new Map(rows.map((row) => [row.date, row.weightKg]));
  return trendWeights(rows.map((row) => ({ date: row.date, weight_kg: row.weightKg }))).map(
    ({ date, trend }) => ({ date, raw: raw.get(date)!, trend }),
  );
}

/**
 * How the trend's weekly pace compares with the goal:
 * - early: not enough data for a fair read (fewer than 3 weigh-ins or under 7 days apart)
 * - on_pace: moving the way the goal wants, at a sustainable pace
 * - fast: moving the right way, faster than the sustainable band
 * - slow: barely moving, though the goal wants movement
 * - opposite: moving against the goal
 * - steady: holding steady, and the goal is to maintain
 * - drifting: moving, though the goal is to maintain
 * - no_goal: no goal picked, so no judgement
 */
export type Pace =
  'early' | 'on_pace' | 'fast' | 'slow' | 'opposite' | 'steady' | 'drifting' | 'no_goal';

/** Weekly change as a share of body weight, per goal. Common coaching bands. */
export const PACE_BANDS = {
  lose: { min: 0.0025, max: 0.01 },
  gain: { min: 0.001, max: 0.005 },
  /** Within this either way counts as holding steady. */
  steady: 0.0025,
} as const;

export const MIN_STORY_WEIGH_INS = 3;
export const MIN_STORY_DAYS = 7;

export type WeightStory = {
  /** Trend at the end minus trend at the start of the window, kg. */
  changeKg: number;
  /** Days between the two trend points used. */
  days: number;
  /** Change per 7 days, kg. */
  weeklyKg: number;
  /** Latest trend weight, kg. */
  trendKg: number;
  pace: Pace;
};

/**
 * The trend's change over the `windowDays` before today. The start is the last trend value on
 * or before `windowDays` ago, or the first one after it. Null with fewer than 2
 * weigh-ins, or when none of them falls in the window.
 */
export function weightStory(
  series: readonly TrendPoint[],
  goal: Goal | null,
  today: IsoDate,
  windowDays: number,
): WeightStory | null {
  if (series.length < 2) return null;
  const from = addDays(today, -windowDays);
  const last = series[series.length - 1]!;
  if (last.date < from) return null;
  const before = [...series].reverse().find((point) => point.date <= from);
  const start = before ?? series.find((point) => point.date >= from)!;
  // The trend only moves at a weigh-in, so before the window it holds at `before`'s value
  // until the window opens: measure from the window's start, not from that older weigh-in.
  const days = daysBetween(before ? from : start.date, last.date);
  if (days <= 0) return null;
  const changeKg = last.trend - start.trend;
  const weeklyKg = (changeKg / days) * 7;
  const used = series.filter((point) => point.date >= start.date).length;
  const early = used < MIN_STORY_WEIGH_INS || days < MIN_STORY_DAYS;
  return {
    changeKg: round2(changeKg),
    days,
    weeklyKg: round2(weeklyKg),
    trendKg: round2(last.trend),
    pace: early ? 'early' : paceFor(goal, weeklyKg / last.trend),
  };
}

/** `weeklyShare` is the weekly change divided by body weight (negative = losing). */
export function paceFor(goal: Goal | null, weeklyShare: number): Pace {
  if (goal === null) return 'no_goal';
  if (goal === 'maintain') {
    return Math.abs(weeklyShare) <= PACE_BANDS.steady ? 'steady' : 'drifting';
  }
  const band = PACE_BANDS[goal];
  // Positive when moving the way the goal wants.
  const toward = goal === 'lose' ? -weeklyShare : weeklyShare;
  if (toward > band.max) return 'fast';
  if (toward >= band.min) return 'on_pace';
  if (toward > -PACE_BANDS.steady) return 'slow';
  return 'opposite';
}

/** The phrase after the change: "on pace for your goal". Empty for early and no goal. */
export function paceSentence(pace: Pace, goal: Goal | null): string {
  const want = goal === 'lose' ? 'lose' : goal === 'gain' ? 'gain' : 'maintain';
  switch (pace) {
    case 'on_pace':
      return 'on pace for your goal';
    case 'fast':
      return `faster than the steady ${want === 'lose' ? 'loss' : 'gain'} your goal aims for`;
    case 'slow':
      return `about level, while your goal is to ${want}`;
    case 'opposite':
      return `moving away from your goal to ${want}`;
    case 'steady':
      return 'holding steady, right for maintaining';
    case 'drifting':
      return 'drifting from your goal to maintain';
    default:
      return '';
  }
}

/** "4 weeks", "9 days", "3 months", "1 week". */
export function spanPhrase(days: number): string {
  if (days >= 60) {
    const months = Math.round(days / 30);
    return `${months} months`;
  }
  if (days >= 14) {
    const weeks = Math.round(days / 7);
    return `${weeks} weeks`;
  }
  if (days === 7) return '1 week';
  return days === 1 ? '1 day' : `${days} days`;
}

export type ProjectionPoint = { date: IsoDate; mid: number; low: number; high: number };

export const PROJECTION_DAYS = 14;
/** Smallest half-width of the band, kg, so a tidy history never shows a false-precise line. */
const MIN_SPREAD_KG = 0.3;

/**
 * Where the trend is heading if the recent pace holds: daily points from the last weigh-in
 * for `days` days, inside a band that widens with time. The band starts from the typical gap
 * between the raw weigh-ins and the trend. Empty when the story is early or missing.
 */
export function projection(
  series: readonly TrendPoint[],
  story: WeightStory | null,
  days = PROJECTION_DAYS,
): ProjectionPoint[] {
  if (!story || story.pace === 'early' || series.length === 0) return [];
  const last = series[series.length - 1]!;
  const recent = series.slice(-14);
  const meanGap =
    recent.reduce((total, point) => total + Math.abs(point.raw - point.trend), 0) / recent.length;
  const spread = Math.max(MIN_SPREAD_KG, meanGap);
  const perDay = story.weeklyKg / 7;
  return Array.from({ length: days + 1 }, (_, day) => {
    const mid = last.trend + perDay * day;
    const half = spread * (0.5 + day / days);
    return {
      date: addDays(last.date, day),
      mid: round2(mid),
      low: round2(mid - half),
      high: round2(mid + half),
    };
  });
}

export type Plotted = { x: number; y: number };

export type TrendGeometry = {
  trend: (Plotted & { date: IsoDate })[];
  raw: (Plotted & { date: IsoDate; weightKg: number })[];
  /** One column per projected day: x and the band's top and bottom. */
  band: { x: number; top: number; bottom: number; mid: number }[];
  /** Kg at the top and bottom edges, for axis labels. */
  high: number;
  low: number;
};

/**
 * Pixel positions in a `width` x `height` box. x is by date across the history and the
 * projection, so gaps between weigh-ins show; y fits the raw dots, the trend and the band,
 * with 10% padding (1 kg when flat). Empty when there is nothing or no room.
 */
export function trendGeometry(
  series: readonly TrendPoint[],
  band: readonly ProjectionPoint[],
  width: number,
  height: number,
): TrendGeometry {
  const empty: TrendGeometry = { trend: [], raw: [], band: [], high: 0, low: 0 };
  if (series.length === 0 || !(width > 0) || !(height > 0)) return empty;
  const first = series[0]!.date;
  const lastDate = band.length > 0 ? band[band.length - 1]!.date : series[series.length - 1]!.date;
  const span = daysBetween(first, lastDate);
  const values = [
    ...series.flatMap((point) => [point.raw, point.trend]),
    ...band.flatMap((point) => [point.low, point.high]),
  ];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = max > min ? (max - min) * 0.1 : 1;
  const low = min - pad;
  const high = max + pad;
  const x = (date: IsoDate) => (span > 0 ? (daysBetween(first, date) / span) * width : width / 2);
  const y = (kg: number) => height - ((kg - low) / (high - low)) * height;
  return {
    trend: series.map((point) => ({ date: point.date, x: x(point.date), y: y(point.trend) })),
    raw: series.map((point) => ({
      date: point.date,
      weightKg: point.raw,
      x: x(point.date),
      y: y(point.raw),
    })),
    band: band.map((point) => ({
      x: x(point.date),
      top: y(point.high),
      bottom: y(point.low),
      mid: y(point.mid),
    })),
    high,
    low,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** A change in the person's units with a real minus sign: "−1.8 lb", "+0.4 kg", "0.0 lb". */
export function formatDelta(kg: number, units: Units): string {
  const value = Math.round((units === 'imperial' ? kgToLb(kg) : kg) * 10) / 10;
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${Math.abs(value).toFixed(1)} ${weightUnitLabel(units)}`;
}

/** Which way the trend points, said in words as well as shown. */
export function direction(story: WeightStory, units: Units): 'down' | 'up' | 'flat' {
  const shown = Math.round((units === 'imperial' ? kgToLb(story.changeKg) : story.changeKg) * 10);
  return shown < 0 ? 'down' : shown > 0 ? 'up' : 'flat';
}

/**
 * The one line under the chart, e.g. "−1.8 lb in 4 weeks, on pace for your goal." Early data
 * says so instead of judging the pace.
 */
export function storyLine(story: WeightStory, goal: Goal | null, units: Units): string {
  const change = `${formatDelta(story.changeKg, units)} in ${spanPhrase(story.days)}`;
  if (story.pace === 'early')
    return `${change} so far. A few more weigh-ins will firm up the trend.`;
  const pace = paceSentence(story.pace, goal);
  return pace ? `${change}, ${pace}.` : `${change}.`;
}

/** A two- or three-word verdict for small places like the Today tile. Empty when none. */
export function paceShort(pace: Pace): string {
  switch (pace) {
    case 'on_pace':
      return 'On pace';
    case 'fast':
      return 'Faster than planned';
    case 'slow':
      return 'About level';
    case 'opposite':
      return 'Off course';
    case 'steady':
      return 'Holding steady';
    case 'drifting':
      return 'Drifting';
    case 'early':
      return 'Early days';
    default:
      return '';
  }
}

/** "4 wk", "9 d": the span in the tile's tight space. */
export function spanShort(days: number): string {
  return days >= 14 ? `${Math.round(days / 7)} wk` : `${days} d`;
}
