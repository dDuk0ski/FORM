import { MICRONUTRIENTS, type DailyNutrient, type MicronutrientCode } from '@/types/nutrients';

export const NUTRIENT_NAMES: Record<MicronutrientCode, string> = {
  fiber: 'Fiber',
  sodium: 'Sodium',
  potassium: 'Potassium',
  calcium: 'Calcium',
  iron: 'Iron',
  magnesium: 'Magnesium',
  vitamin_c: 'Vitamin C',
  vitamin_d: 'Vitamin D',
};

type Row = { code: string; amount: number | string | null };
type Reference = {
  code: string;
  name: string;
  unit: string;
  rda: number | string | null;
  upper_limit: number | string | null;
};

const num = (value: number | string | null | undefined): number | null => {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/** Sum food_log_nutrients rows into one total per nutrient, in the app's order. */
export function sumDailyNutrients(rows: Row[], references: Reference[]): DailyNutrient[] {
  return MICRONUTRIENTS.map((code) => {
    const ref = references.find((r) => r.code === code);
    const mine = rows.filter((row) => row.code === code);
    const known = mine.map((row) => num(row.amount)).filter((v): v is number => v !== null);
    return {
      code,
      name: NUTRIENT_NAMES[code],
      unit: ref?.unit ?? '',
      amount: known.length ? known.reduce((a, b) => a + b, 0) : null,
      unknown: mine.length - known.length,
      daily_value: num(ref?.rda),
      upper_limit: num(ref?.upper_limit),
    };
  });
}

/** 0 to 1 of the daily value, or of the limit for sodium; null when there is nothing to compare. */
export function nutrientFraction(n: DailyNutrient): number | null {
  const reference = n.daily_value ?? n.upper_limit;
  if (!reference || n.amount === null) return null;
  return n.amount / reference;
}

/** "4.4 g", "201 mg", "0.2 µg". */
export function formatNutrientAmount(amount: number | null, unit: string): string {
  if (amount === null) return `– ${unit}`;
  const shown = amount >= 100 ? Math.round(amount) : Math.round(amount * 10) / 10;
  return `${shown.toLocaleString('en-US')} ${unit}`;
}

/** "54% of daily value", "12% of limit", or null. */
export function nutrientCaption(n: DailyNutrient): string | null {
  const fraction = nutrientFraction(n);
  if (fraction === null) return null;
  const pct = Math.round(fraction * 100);
  return n.daily_value ? `${pct}% of daily value` : `${pct}% of limit`;
}

/** "magnesium", "vitamin C". */
export function nutrientLabel(code: string): string {
  const name = NUTRIENT_NAMES[code as MicronutrientCode] ?? code;
  return name.startsWith('Vitamin') ? name : name.toLowerCase();
}
