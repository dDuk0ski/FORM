import type { IsoDate } from './api';

/** Raw rows the weekly report is computed from. Dates are the user's local days. */
export interface InsightsInput {
  weighIns: { date: IsoDate; weight_kg: number }[];
  /** One row per logged food. */
  foods: { date: IsoDate; kcal: number | null; protein_g: number | null }[];
  /** Target history; each day uses the latest one in effect. */
  targets: { effective_date: IsoDate; kcal: number; protein_g: number }[];
  sets: { date: IsoDate; exercise: string; weight_kg: number; reps: number; rir: number | null }[];
  nutrients: { date: IsoDate; code: string; amount: number | null }[];
  dailyValues: { code: string; rda: number | null }[];
}

export interface WeeklyReport {
  start: IsoDate;
  end: IsoDate;
  weight: { from: number; to: number; change: number; weighIns: number } | null;
  calories: { daysLogged: number; average: number; target: number | null; onTargetDays: number };
  protein: { daysLogged: number; average: number; target: number | null; hitDays: number };
  strength: { exercise: string; best: number; previous: number | null; changePct: number | null }[];
  lowNutrients: { code: string; pct: number }[];
}

export interface InsightsService {
  /** Everything needed for the week ending `end` (and the week before it, for comparisons). */
  load(end: IsoDate): Promise<InsightsInput>;
  /** Every logged working set from `from` to `to` (inclusive), for Progress's records. */
  training(from: IsoDate, to: IsoDate): Promise<InsightsInput['sets']>;
}
