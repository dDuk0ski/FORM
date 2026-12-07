import { toEan13 } from './barcode';
import {
  FOOD_NUTRIENT_CODES,
  FOOD_NUTRIENT_FIELDS,
  GRAMS_PER_UNIT,
  emptyNutrientAmounts,
  type FoodNutrientCode,
  type NutrientAmounts,
} from './foodNutrients';
import type { Food } from '@/types/food';

import type { ParsedLabel } from './nutritionLabel';

// The "Create a food" form: what the person types, how it is checked, and what is saved.
// Pure, so the rules are tested without a screen.
//
// Nutrients are typed per serving, as printed on a label, and saved per 100 g (the database
// unit). A blank field is unknown: saved as null with is_known = false, never 0. A typed 0 is
// a measured zero.

export type FoodDataTier = 'manual' | 'label';

/** Everything on the form, as typed. */
export interface FoodEntryValues {
  name: string;
  brand: string;
  /** Grams in one serving. Required: it turns per-serving values into per-100 g ones. */
  servingGrams: string;
  /** Optional household measure ("1 bar", "2/3 cup"). */
  servingLabel: string;
  nutrients: Record<FoodNutrientCode, string>;
}

/** A user's food, ready to save. Nutrients are per 100 g; null is unknown. */
export interface NewUserFood {
  id: string;
  name: string;
  brand: string | null;
  barcode: string | null;
  serving_g: number;
  serving_label: string;
  data_tier: FoodDataTier;
  nutrients_per_100g: NutrientAmounts;
}

export type FoodEntryField = 'name' | 'brand' | 'servingGrams' | 'servingLabel' | FoodNutrientCode;
export type FoodEntryErrors = Partial<Record<FoodEntryField | 'form', string>>;

export const MAX_NAME_LENGTH = 120;
export const MAX_LABEL_LENGTH = 40;
export const MAX_SERVING_GRAMS = 5000;
/** Pure fat is about 900 kcal per 100 g; nothing a person eats is denser. */
export const MAX_KCAL_PER_100G = 900;
const MACRO_CODES: readonly FoodNutrientCode[] = ['protein', 'carbohydrate', 'fat'];

export function emptyFoodEntry(
  init?: Partial<Pick<FoodEntryValues, 'name' | 'brand'>>,
): FoodEntryValues {
  return {
    name: init?.name ?? '',
    brand: init?.brand ?? '',
    servingGrams: '',
    servingLabel: '',
    nutrients: Object.fromEntries(FOOD_NUTRIENT_CODES.map((code) => [code, ''])) as Record<
      FoodNutrientCode,
      string
    >,
  };
}

/**
 * A typed number: "12", "12.5", "12,5" (decimal comma) or " 12 ". Blank is null (unknown).
 * Anything else, including negatives, is NaN so the form can say what is wrong.
 */
export function parseAmount(text: string): number | null {
  const trimmed = text.trim().replace(',', '.');
  if (trimmed === '') return null;
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(trimmed)) return Number.NaN;
  return Number(trimmed);
}

/** A number for a form field: at most two decimals, no trailing zeros. */
export function formatAmount(value: number): string {
  return String(Math.round(value * 100) / 100);
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * The serving as the food screens show it: "1 bar (40 g)", or "40 g" with no measure. A
 * measure that already names its grams ("30 g") is kept as typed.
 */
export function servingLabelFor(measure: string, grams: number): string {
  const g = `${formatAmount(grams)} g`;
  if (measure === '') return g;
  if (/\d\s*g\b/i.test(measure)) return measure;
  return `${measure} (${g})`;
}

/** Per-serving amount → per 100 g. */
export function perServingToPer100g(amount: number, servingGrams: number): number {
  return round3((amount * 100) / servingGrams);
}

/**
 * Check the form. Returns the food to save, or the errors to show next to each field.
 * Every nutrient may be blank, but not all of them: a food with nothing known can't count
 * toward anything.
 */
export function validateFoodEntry(
  values: FoodEntryValues,
  extra: { id: string; barcode?: string | null; dataTier: FoodDataTier },
): { ok: true; food: NewUserFood } | { ok: false; errors: FoodEntryErrors } {
  const errors: FoodEntryErrors = {};
  const name = values.name.trim().replace(/\s+/g, ' ');
  const brand = values.brand.trim().replace(/\s+/g, ' ');
  const servingLabel = values.servingLabel.trim().replace(/\s+/g, ' ');

  if (name === '') errors.name = 'Give the food a name.';
  else if (name.length > MAX_NAME_LENGTH)
    errors.name = `Keep the name under ${MAX_NAME_LENGTH} characters.`;
  if (brand.length > MAX_NAME_LENGTH)
    errors.brand = `Keep the brand under ${MAX_NAME_LENGTH} characters.`;
  if (servingLabel.length > MAX_LABEL_LENGTH)
    errors.servingLabel = `Keep it under ${MAX_LABEL_LENGTH} characters.`;

  const serving = parseAmount(values.servingGrams);
  if (serving === null) errors.servingGrams = 'Enter the serving size in grams.';
  else if (Number.isNaN(serving)) errors.servingGrams = 'Enter a number, like 30.';
  else if (serving <= 0) errors.servingGrams = 'The serving must be more than 0 g.';
  else if (serving > MAX_SERVING_GRAMS)
    errors.servingGrams = `Enter a serving up to ${MAX_SERVING_GRAMS} g.`;
  const servingOk = errors.servingGrams === undefined && serving !== null;

  const perServing = emptyNutrientAmounts();
  for (const field of FOOD_NUTRIENT_FIELDS) {
    const amount = parseAmount(values.nutrients[field.code]);
    if (amount === null) continue;
    if (Number.isNaN(amount)) {
      errors[field.code] = 'Enter a number, or leave it blank if the label doesn’t say.';
      continue;
    }
    perServing[field.code] = amount;
    if (!servingOk) continue;
    if (field.unit === 'kcal') {
      if (perServingToPer100g(amount, serving) > MAX_KCAL_PER_100G)
        errors[field.code] =
          `That’s more than ${MAX_KCAL_PER_100G} kcal per 100 g. Check it and the serving size.`;
    } else if (amount * GRAMS_PER_UNIT[field.unit] > serving) {
      errors[field.code] = `Can’t be more than the serving (${formatAmount(serving)} g).`;
    }
  }

  if (servingOk) {
    const macroGrams = MACRO_CODES.reduce((sum, code) => sum + (perServing[code] ?? 0), 0);
    // A little slack: labels round each value.
    if (macroGrams > serving * 1.02 + 1 && MACRO_CODES.every((code) => !errors[code])) {
      errors.form = `Protein, carbs and fat add up to more than the serving (${formatAmount(serving)} g). Check the serving size.`;
    }
  }

  if (FOOD_NUTRIENT_CODES.every((code) => values.nutrients[code].trim() === '')) {
    errors.form ??=
      'Enter at least one value, like calories. Leave the rest blank if you don’t know them.';
  }

  if (Object.keys(errors).length > 0 || !servingOk) return { ok: false, errors };

  const per100g = emptyNutrientAmounts();
  for (const code of FOOD_NUTRIENT_CODES) {
    const amount = perServing[code];
    per100g[code] = amount === null ? null : perServingToPer100g(amount, serving);
  }
  const barcode = extra.barcode?.trim() ? toEan13(extra.barcode.trim()) : null;

  return {
    ok: true,
    food: {
      id: extra.id,
      name,
      brand: brand === '' ? null : brand,
      barcode,
      serving_g: serving,
      serving_label: servingLabelFor(servingLabel, serving),
      data_tier: extra.dataTier,
      nutrients_per_100g: per100g,
    },
  };
}

/**
 * Fill the form from a scanned label. Name and brand are kept. Every nutrient field is
 * replaced: what the scan read, per serving, or blank when it read nothing for it, so a value
 * from before the scan is never mixed with the label's. A label that only gives per-100 g
 * values with no serving size in grams is entered as a 100 g serving.
 */
export function valuesFromLabel(current: FoodEntryValues, label: ParsedLabel): FoodEntryValues {
  let servingGrams = label.servingGrams;
  let servingLabel = label.servingLabel;
  let scale = 1;
  if (label.basis === '100g') {
    if (servingGrams === null) {
      servingGrams = 100;
      servingLabel = null;
    } else {
      scale = servingGrams / 100;
    }
  }

  const nutrients = { ...current.nutrients };
  for (const code of FOOD_NUTRIENT_CODES) {
    const value = label.values[code];
    nutrients[code] = value === undefined ? '' : formatAmount(value * scale);
  }

  return {
    ...current,
    servingGrams: servingGrams === null ? current.servingGrams : formatAmount(servingGrams),
    servingLabel: servingLabel ?? (servingGrams === null ? current.servingLabel : ''),
    nutrients,
  };
}

/** Whether any of the eight nutrients under "More nutrients" has a value (to open it). */
export function hasSecondaryValues(values: FoodEntryValues): boolean {
  return FOOD_NUTRIENT_FIELDS.some(
    (field) => !field.primary && values.nutrients[field.code].trim() !== '',
  );
}

/** A saved user food as search and food detail show it (one serving, macros per 100 g). */
export function userFoodToFood(food: NewUserFood): Food {
  const n = food.nutrients_per_100g;
  return {
    id: food.id,
    name: food.name,
    brand: food.brand,
    macros_per_100g: {
      kcal: n.energy_kcal,
      protein_g: n.protein,
      carb_g: n.carbohydrate,
      fat_g: n.fat,
    },
    servings: [{ id: 'default', label: food.serving_label, grams: food.serving_g }],
  };
}
