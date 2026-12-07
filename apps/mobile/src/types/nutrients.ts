import type { IsoDate } from './api';

/** The eight nutrients shown beside calories and macros (the MVP's twelve). */
export const MICRONUTRIENTS = [
  'fiber',
  'sodium',
  'potassium',
  'calcium',
  'iron',
  'magnesium',
  'vitamin_c',
  'vitamin_d',
] as const;
export type MicronutrientCode = (typeof MICRONUTRIENTS)[number];

/** One nutrient's total for a day, from food_log_nutrients. */
export interface DailyNutrient {
  code: MicronutrientCode;
  name: string;
  unit: string;
  /** Sum of the known values; null when no logged food has a value. */
  amount: number | null;
  /** How many logged foods have no value for it (left out of `amount`, never counted as 0). */
  unknown: number;
  /** FDA Daily Value (nutrients.rda); null for sodium, which has a limit instead. */
  daily_value: number | null;
  upper_limit: number | null;
}

export interface NutrientService {
  daily(date: IsoDate): Promise<DailyNutrient[]>;
}
