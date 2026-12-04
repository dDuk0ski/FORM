import type { IsoDate } from '@/types/api';
import type { BodyMetric } from '@/types/bodyMetrics';

import { addDays, daysBetween, formatMonthYear } from './dates';

// Pure rules for the Progress screen. Dates are the device's local days ("YYYY-MM-DD"), and
// weights stay in kilograms here: converting to the person's units happens once, on screen
// (src/lib/units.ts).

export type RangeKind = 'week' | 'month' | 'year';

export const RANGE_KINDS: readonly RangeKind[] = ['week', 'month', 'year'];

/** How many days each range covers, today included. */
export const RANGE_DAYS: Record<RangeKind, number> = { week: 7, month: 30, year: 365 };

export type DateRange = {
  kind: RangeKind;
  /** First day in the range (inclusive). */
  from: IsoDate;
  /** Last day in the range (inclusive): today. */
  to: IsoDate;
  days: number;
};

/** The last 7 / 30 / 365 local days, today included. */
export function rangeFor(kind: RangeKind, today: IsoDate): DateRange {
  const days = RANGE_DAYS[kind];
  return { kind, from: addDays(today, -(days - 1)), to: today, days };
}

/** The weigh-ins inside `range`, oldest first. */
export function pointsInRange(rows: readonly BodyMetric[], range: DateRange): BodyMetric[] {
  return rows
    .filter((row) => row.date >= range.from && row.date <= range.to)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Latest minus first, in kg (2 decimals). Null with fewer than 2 points. Oldest first. */
export function weightChange(points: readonly BodyMetric[]): number | null {
  if (points.length < 2) {
    return null;
  }
  const first = points[0]!;
  const last = points[points.length - 1]!;
  return Math.round((last.weightKg - first.weightKg) * 100) / 100;
}

/** The newest weigh-in by date, or null when there are none. Any order in. */
export function latestWeighIn(rows: readonly BodyMetric[]): BodyMetric | null {
  let latest: BodyMetric | null = null;
  for (const row of rows) {
    if (latest === null || row.date > latest.date) {
      latest = row;
    }
  }
  return latest;
}

/** The newest weigh-in's weight in kg, or null when there are none. */
export function currentWeight(rows: readonly BodyMetric[]): number | null {
  return latestWeighIn(rows)?.weightKg ?? null;
}

/** Month and year of the first weigh-in, e.g. "Jan 2026", or null when there are none. */
export function trackingSince(rows: readonly BodyMetric[]): string | null {
  let first: IsoDate | null = null;
  for (const row of rows) {
    if (first === null || row.date < first) {
      first = row.date;
    }
  }
  return first === null ? null : formatMonthYear(first);
}

/**
 * Consecutive active days ending today. When today has no activity yet, counting starts at
 * yesterday, so the streak does not look broken before the person has logged anything today.
 */
export function streak(activeDates: Iterable<IsoDate>, today: IsoDate): number {
  const active = new Set(activeDates);
  let day = active.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (active.has(day)) {
    count += 1;
    day = addDays(day, -1);
  }
  return count;
}

export type ActivityDay = { date: IsoDate; active: boolean };

/** The last 28 days, today included, oldest first (4 rows of 7). */
export function last28(activeDates: Iterable<IsoDate>, today: IsoDate): ActivityDay[] {
  const active = new Set(activeDates);
  return Array.from({ length: 28 }, (_, index) => {
    const date = addDays(today, index - 27);
    return { date, active: active.has(date) };
  });
}

export type ChartPoint = { x: number; y: number; date: IsoDate; weightKg: number };

/** Fraction of the min-max spread added above and below the line. */
const Y_PADDING = 0.1;
/** Padding in kg when every weight is the same, so the flat line sits in the middle. */
const FLAT_PADDING_KG = 1;

/**
 * Map weigh-ins (oldest first) to pixels in a `width` x `height` box: x by date (so gaps
 * between weigh-ins show as gaps), y by weight with 10% padding above the max and below the
 * min. One point, equal weights and a single day never divide by zero: they are centered.
 */
export function chartPoints(
  points: readonly BodyMetric[],
  width: number,
  height: number,
): ChartPoint[] {
  if (points.length === 0 || !(width > 0) || !(height > 0)) {
    return [];
  }
  const firstDate = points[0]!.date;
  const span = daysBetween(firstDate, points[points.length - 1]!.date);
  let min = Infinity;
  let max = -Infinity;
  for (const point of points) {
    min = Math.min(min, point.weightKg);
    max = Math.max(max, point.weightKg);
  }
  const spread = max - min;
  const pad = spread > 0 ? spread * Y_PADDING : FLAT_PADDING_KG;
  const low = min - pad;
  const high = max + pad;
  return points.map((point) => ({
    x: span > 0 ? (daysBetween(firstDate, point.date) / span) * width : width / 2,
    y: height - ((point.weightKg - low) / (high - low)) * height,
    date: point.date,
    weightKg: point.weightKg,
  }));
}

export type AxisLabel = { date: IsoDate; /** 0 (left edge) to 1 (right edge). */ at: number };

/** Up to `max` evenly spaced dates under the chart, first and last point included. */
export function xLabels(points: readonly BodyMetric[], max = 5): AxisLabel[] {
  if (points.length === 0) {
    return [];
  }
  const first = points[0]!.date;
  const span = daysBetween(first, points[points.length - 1]!.date);
  if (span === 0) {
    return [{ date: first, at: 0.5 }];
  }
  const count = Math.min(Math.max(2, max), span + 1);
  const labels: AxisLabel[] = [];
  for (let i = 0; i < count; i += 1) {
    const offset = Math.round((i * span) / (count - 1));
    if (labels.length === 0 || labels[labels.length - 1]!.date !== addDays(first, offset)) {
      labels.push({ date: addDays(first, offset), at: offset / span });
    }
  }
  return labels;
}
