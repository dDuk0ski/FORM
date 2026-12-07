import type { IsoDate } from '@/types/api';
import type { BodyMetric, Units } from '@/types/bodyMetrics';

import { weightInUnits } from './units';

// Rules for the weigh-in screen's weight box and step buttons. All values here are in the
// person's units (lb or kg) with one decimal, the same numbers the screen shows.

/** The four step buttons, in the person's unit. */
export const WEIGHT_STEPS = [-1, -0.1, 0.1, 1] as const;

/** Where the box starts when there is no weigh-in at all. Never saved unless confirmed. */
export const PLACEHOLDER_WEIGHT: Record<Units, number> = { imperial: 150, metric: 70 };

/**
 * `value` plus `step`, worked out in whole tenths so repeated 0.1 taps never drift
 * (173.0 + 0.1 three times is exactly 173.3). Never below 0.
 */
export function stepWeight(value: number, step: number): number {
  const tenths = Math.round(value * 10) + Math.round(step * 10);
  return Math.max(0, tenths) / 10;
}

export type StartWeight = {
  /** In the person's units, one decimal. */
  value: number;
  /**
   * today: today's saved weigh-in. latest: the most recent weigh-in before today.
   * placeholder: no weigh-ins at all, so only a suggestion the person must confirm.
   */
  source: 'today' | 'latest' | 'placeholder';
};

/**
 * The value the weight box starts from. `entries` is newest first. With no weigh-ins yet, the
 * hint is the weight entered during setup (`setupWeightKg`) rather than a generic number.
 */
export function startWeight(
  entries: BodyMetric[],
  today: IsoDate,
  units: Units,
  setupWeightKg: number | null = null,
): StartWeight {
  const todays = entries.find((entry) => entry.date === today);
  if (todays) {
    return { value: weightInUnits(todays.weightKg, units), source: 'today' };
  }
  const latest = entries[0];
  if (latest) {
    return { value: weightInUnits(latest.weightKg, units), source: 'latest' };
  }
  const value = setupWeightKg ? weightInUnits(setupWeightKg, units) : PLACEHOLDER_WEIGHT[units];
  return { value, source: 'placeholder' };
}

/** The most recent weigh-in before `today`, or null. `entries` is newest first. */
export function previousWeighIn(entries: BodyMetric[], today: IsoDate): BodyMetric | null {
  return entries.find((entry) => entry.date < today) ?? null;
}

/**
 * `current - previous` for two values already in the person's units, e.g. "-1.2", "+0.4" or
 * "0.0". Done in tenths so it matches the two numbers on screen.
 */
export function formatChange(current: number, previous: number): string {
  const tenths = Math.round(current * 10) - Math.round(previous * 10);
  const sign = tenths > 0 ? '+' : tenths < 0 ? '-' : '';
  return `${sign}${(Math.abs(tenths) / 10).toFixed(1)}`;
}
