import type { Units } from '@/types/bodyMetrics';

// Weight is stored in kilograms and waist in centimeters. Pounds and inches exist only for
// display and input, so every conversion happens here.

const KG_PER_LB = 0.45359237;
const CM_PER_IN = 2.54;

export function kgToLb(kg: number): number {
  return kg / KG_PER_LB;
}

export function lbToKg(lb: number): number {
  return lb * KG_PER_LB;
}

export function cmToIn(cm: number): number {
  return cm / CM_PER_IN;
}

export function inToCm(inches: number): number {
  return inches * CM_PER_IN;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  // EPSILON keeps values like 1.005 from rounding down because of binary floating point.
  return Math.round((value + Math.sign(value) * Number.EPSILON) * factor) / factor;
}

export function weightUnitLabel(units: Units): 'lb' | 'kg' {
  return units === 'imperial' ? 'lb' : 'kg';
}

export function waistUnitLabel(units: Units): 'in' | 'cm' {
  return units === 'imperial' ? 'in' : 'cm';
}

/** A stored kg value in the person's units, rounded to one decimal (what the screen shows). */
export function weightInUnits(kg: number, units: Units): number {
  return roundTo(units === 'imperial' ? kgToLb(kg) : kg, 1);
}

/** A stored cm value in the person's units, rounded to one decimal. */
export function waistInUnits(cm: number, units: Units): number {
  return roundTo(units === 'imperial' ? cmToIn(cm) : cm, 1);
}

/** e.g. "173.0 lb" or "78.5 kg". */
export function formatWeight(kg: number, units: Units): string {
  return `${weightInUnits(kg, units).toFixed(1)} ${weightUnitLabel(units)}`;
}

/** e.g. "32.0 in" or "81.3 cm". */
export function formatWaist(cm: number, units: Units): string {
  return `${waistInUnits(cm, units).toFixed(1)} ${waistUnitLabel(units)}`;
}

/**
 * The change from `previousKg` to `currentKg` as shown, e.g. "-0.4 lb", "+1.2 kg" or
 * "0.0 lb". Worked out from the two rounded values on screen so the numbers always agree.
 */
export function formatWeightChange(currentKg: number, previousKg: number, units: Units): string {
  const diff = roundTo(weightInUnits(currentKg, units) - weightInUnits(previousKg, units), 1);
  const sign = diff > 0 ? '+' : diff < 0 ? '-' : '';
  return `${sign}${Math.abs(diff).toFixed(1)} ${weightUnitLabel(units)}`;
}

/** Text for an input box, one decimal, e.g. "173.0". */
export function weightInputText(kg: number, units: Units): string {
  return weightInUnits(kg, units).toFixed(1);
}

export function waistInputText(cm: number, units: Units): string {
  return waistInUnits(cm, units).toFixed(1);
}

const DECIMAL_PATTERN = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/;

/**
 * A typed number, with "." or "," as the decimal mark. Empty, blank or anything else that is
 * not a plain number (letters, thousands separators, two marks) is null.
 */
export function parseDecimal(text: string): number | null {
  const trimmed = text.trim();
  if (!DECIMAL_PATTERN.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed.replace(',', '.'));
  return Number.isFinite(value) ? value : null;
}

type Range = { min: number; max: number };

/** Plausible ranges, in the units the person types. */
export const WEIGHT_RANGE: Record<Units, Range> = {
  metric: { min: 20, max: 400 },
  imperial: { min: 44, max: 880 },
};

export const WAIST_RANGE: Record<Units, Range> = {
  metric: { min: 20, max: 300 },
  imperial: { min: 8, max: 118 },
};

function validate(
  value: number | null,
  range: Range,
  unit: string,
  noun: 'weight' | 'waist',
): string | null {
  if (value === null || !Number.isFinite(value)) {
    return `Enter your ${noun} as a number, like ${noun === 'weight' ? '72.5' : '32'}.`;
  }
  if (value <= 0) {
    return `${noun === 'weight' ? 'Weight' : 'Waist'} must be more than 0.`;
  }
  if (value < range.min || value > range.max) {
    return `Enter a ${noun} between ${range.min} and ${range.max} ${unit}.`;
  }
  return null;
}

/** A user-safe message for a weight typed in `units`, or null when it is fine. */
export function validateWeight(value: number | null, units: Units): string | null {
  return validate(value, WEIGHT_RANGE[units], weightUnitLabel(units), 'weight');
}

/** A user-safe message for a waist typed in `units`, or null when it is fine. */
export function validateWaist(value: number | null, units: Units): string | null {
  return validate(value, WAIST_RANGE[units], waistUnitLabel(units), 'waist');
}

/** Kilograms to store for a weight typed in `units`: 2 decimals. */
export function toStoredKg(value: number, units: Units): number {
  return roundTo(units === 'imperial' ? lbToKg(value) : value, 2);
}

/** Centimeters to store for a waist typed in `units`: 1 decimal. */
export function toStoredCm(value: number, units: Units): number {
  return roundTo(units === 'imperial' ? inToCm(value) : value, 1);
}

export type WeightInput = { ok: true; kg: number } | { ok: false; error: string };
export type WaistInput = { ok: true; cm: number | null } | { ok: false; error: string };

/** Read the weight box: required. */
export function readWeightInput(text: string, units: Units): WeightInput {
  if (text.trim() === '') {
    return { ok: false, error: 'Enter your weight.' };
  }
  const value = parseDecimal(text);
  const error = validateWeight(value, units);
  if (error !== null || value === null) {
    return { ok: false, error: error ?? 'Enter your weight.' };
  }
  return { ok: true, kg: toStoredKg(value, units) };
}

/** Read the waist box: optional, so an empty box is null (not recorded), never 0. */
export function readWaistInput(text: string, units: Units): WaistInput {
  if (text.trim() === '') {
    return { ok: true, cm: null };
  }
  const value = parseDecimal(text);
  const error = validateWaist(value, units);
  if (error !== null || value === null) {
    return { ok: false, error: error ?? 'Enter your waist as a number.' };
  }
  return { ok: true, cm: toStoredCm(value, units) };
}
