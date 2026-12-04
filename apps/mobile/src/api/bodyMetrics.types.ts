import type { BodyMetric, Units } from '@/types/bodyMetrics';

/** Failure from the body metrics service, with a message that is safe to show to the user. */
export class BodyMetricsError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'BodyMetricsError';
    this.code = code;
  }
}

/** Everything the weigh-in UI needs from a data source. */
export interface BodyMetricsService {
  /** The most recent weigh-ins, newest date first, at most `limit` (default 30). */
  list(limit?: number): Promise<BodyMetric[]>;
  /**
   * Save one day's weigh-in. One row per day: saving again on the same date replaces that
   * day's row (weight and waist), it never adds a second one. Resolves to the saved row.
   */
  save(metric: BodyMetric): Promise<BodyMetric>;
  /** The person's units. Missing or unknown means 'imperial'. */
  getUnits(): Promise<Units>;
}

export const SIGN_IN_TO_SAVE = 'Sign in to save your weight.';
