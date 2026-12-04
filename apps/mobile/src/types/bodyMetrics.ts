import type { IsoDate } from '@/types/api';

// Body metrics (weigh-ins) for the app. Mirrors public.body_metrics on main:
// (user_id, date DATE, weight_kg DECIMAL NOT NULL, waist_cm DECIMAL), one row per user per day.
// Weight is always kilograms and waist always centimeters here; pounds and inches exist only
// on screen (see src/lib/units.ts). No user_id on the client: the server fills it.

/** profiles.units. A missing or null value is treated as 'imperial'. */
export type Units = 'metric' | 'imperial';

export const DEFAULT_UNITS: Units = 'imperial';

/** One day's weigh-in. */
export interface BodyMetric {
  /** The local calendar day, "YYYY-MM-DD". */
  date: IsoDate;
  /** Always present and above 0 (the table's CHECK). */
  weightKg: number;
  /** Null when not recorded. Never 0 for "unknown". */
  waistCm: number | null;
}

/** Where body metrics are stored: "mock" is this device only. */
export type BodyMetricsDataSource = 'mock' | 'api';
