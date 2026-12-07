import type { IsoDate } from '@/types/api';
import type { BodyMetric } from '@/types/bodyMetrics';

import { addDays, formatMonthYear } from './dates';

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
