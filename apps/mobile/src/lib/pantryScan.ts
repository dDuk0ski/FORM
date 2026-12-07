// Pure helpers for scanning food into the pantry: package math, default expiry dates, and the
// running list in grocery scan mode. No React, no I/O.

import { addDays } from '@/lib/dates';
import type { PantryCategory } from '@/lib/pantry';
import type { ShoppingItem } from '@/lib/shoppingList';
import type { IsoDate } from '@/types/api';
import type { PantryItem, PantryItemInput } from '@/types/pantry';

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

// ---- package math ----

/**
 * What goes in the pantry after eating `portionG` from a fresh package of `packageG`.
 * Null when the package size is unknown (ask the user instead). 0 when the portion is the
 * whole package or more, so there is nothing to put away.
 */
export function restOfPackage(packageG: number | null | undefined, portionG: number): number | null {
  if (packageG == null || !Number.isFinite(packageG) || packageG <= 0) return null;
  return Math.max(0, round1(packageG - Math.max(0, portionG)));
}

/** True when the pantry already holds some of this food, so a log simply deducts from it. */
export function isInPantry(items: readonly PantryItem[], foodId: string): boolean {
  return items.some((item) => item.food_id === foodId && (item.grams ?? item.quantity) > 0);
}

// ---- expiry defaults ----

/**
 * Rough fridge life of a freshly bought item, in days. Null means no default date
 * (staples: pasta, rice, tins, flour and the like). Always editable.
 */
export const DEFAULT_EXPIRY_DAYS: Record<PantryCategory, number | null> = {
  dairy: 7,
  produce: 5,
  protein: 3,
  bakery: 4,
  other: null,
};

export function defaultExpiry(category: PantryCategory, today: IsoDate): IsoDate | null {
  const days = DEFAULT_EXPIRY_DAYS[category];
  return days === null ? null : addDays(today, days);
}

// Checked in order; the first category with a matching word wins. Whole words only, so
// "peanut butter" is not dairy just because of "butter" (it is caught as a staple first).
const CATEGORY_WORDS: [PantryCategory, string[]][] = [
  ['other', ['peanut butter', 'almond butter', 'pasta', 'rice', 'flour', 'oats', 'cereal', 'canned', 'tinned', 'beans', 'lentils', 'sauce', 'oil', 'spread', 'protein powder', 'whey']],
  ['dairy', ['milk', 'yogurt', 'yoghurt', 'cheese', 'butter', 'cream', 'kefir', 'skyr', 'quark', 'cottage', 'mozzarella', 'feta']],
  ['protein', ['chicken', 'beef', 'pork', 'turkey', 'lamb', 'mince', 'minced', 'steak', 'ham', 'bacon', 'sausage', 'sausages', 'salmon', 'tuna', 'fish', 'cod', 'shrimp', 'prawns', 'tofu', 'meat']],
  ['produce', ['apple', 'apples', 'banana', 'bananas', 'berries', 'strawberries', 'blueberries', 'grapes', 'orange', 'oranges', 'lemon', 'lettuce', 'salad', 'spinach', 'tomato', 'tomatoes', 'cucumber', 'carrot', 'carrots', 'pepper', 'peppers', 'broccoli', 'onion', 'onions', 'potato', 'potatoes', 'avocado', 'mushrooms', 'fruit', 'vegetables']],
  ['bakery', ['bread', 'bagel', 'bagels', 'bun', 'buns', 'roll', 'rolls', 'tortilla', 'tortillas', 'wrap', 'wraps', 'croissant', 'pita']],
];

/** Best guess at a pantry category from a product name. 'other' (no expiry) when unsure. */
export function guessCategory(name: string): PantryCategory {
  const text = ` ${name.toLowerCase().replace(/[^a-z]+/g, ' ')} `;
  for (const [category, words] of CATEGORY_WORDS) {
    if (words.some((word) => text.includes(` ${word} `))) return category;
  }
  return 'other';
}

// ---- grocery scan mode ----

/** One line in grocery scan mode. A known food, or a barcode nobody knows (food_id null). */
export interface ScanRow {
  /** The barcode; also the row's key, so scanning the same product again adds to this row. */
  barcode: string;
  food_id: string | null;
  name: string;
  /** One package in grams, null when unknown. */
  package_g: number | null;
  /** How many packages were scanned. */
  count: number;
  /** Grams to put in the pantry; null until the user types one (unknown package size). */
  grams: number | null;
  category: PantryCategory;
  expiration_date: IsoDate | null;
  /** The shopping list item this scan ticked, so Done does not add it a second time. */
  shopping_item_id: string | null;
}

export interface ScannedFood {
  barcode: string;
  /** Null for a 404: the product is not known anywhere. */
  food: { id: string; name: string; package_g?: number | null } | null;
}

/**
 * Add one scan to the list. The same barcode again counts another package (amount grows by
 * a package when the size is known). A new one goes on top, with its category guessed from
 * the name and a default expiry.
 */
export function addScan(rows: readonly ScanRow[], scan: ScannedFood, today: IsoDate): ScanRow[] {
  const existing = rows.find((row) => row.barcode === scan.barcode);
  if (existing) {
    return rows.map((row) =>
      row === existing
        ? {
            ...row,
            count: row.count + 1,
            grams: row.package_g !== null && row.grams !== null ? round1(row.grams + row.package_g) : row.grams,
          }
        : row,
    );
  }
  const name = scan.food?.name ?? '';
  const packageG = scan.food?.package_g ?? null;
  const category = scan.food ? guessCategory(name) : 'other';
  const row: ScanRow = {
    barcode: scan.barcode,
    food_id: scan.food?.id ?? null,
    name,
    package_g: packageG && packageG > 0 ? packageG : null,
    count: 1,
    grams: packageG && packageG > 0 ? packageG : null,
    category,
    expiration_date: defaultExpiry(category, today),
    shopping_item_id: null,
  };
  return [row, ...rows];
}

export function updateRow(rows: readonly ScanRow[], barcode: string, patch: Partial<ScanRow>): ScanRow[] {
  return rows.map((row) => (row.barcode === barcode ? { ...row, ...patch } : row));
}

/** Changing a row's category moves its expiry to that category's default. */
export function setRowCategory(
  rows: readonly ScanRow[],
  barcode: string,
  category: PantryCategory,
  today: IsoDate,
): ScanRow[] {
  return updateRow(rows, barcode, { category, expiration_date: defaultExpiry(category, today) });
}

export function removeRow(rows: readonly ScanRow[], barcode: string): ScanRow[] {
  return rows.filter((row) => row.barcode !== barcode);
}

/**
 * The unchecked shopping list item a scan crosses off: same food first, else the same name
 * typed as free text (case and spacing ignored). Null when nothing matches.
 */
export function matchShoppingItem(
  list: readonly ShoppingItem[],
  food: { id: string; name: string },
): ShoppingItem | null {
  const open = list.filter((item) => !item.checked);
  const name = food.name.trim().toLowerCase();
  return (
    open.find((item) => item.food_id === food.id) ??
    open.find((item) => !item.food_id && item.name.trim().toLowerCase() === name) ??
    null
  );
}

/** A row can be saved once it has a name and, if it has an amount, a positive one. */
export function rowProblem(row: ScanRow): string | null {
  if (row.name.trim() === '') return 'Add a name';
  if (row.grams !== null && !(row.grams > 0 && row.grams <= MAX_PANTRY_GRAMS)) {
    return `Enter grams from 0.1 to ${MAX_PANTRY_GRAMS}`;
  }
  return null;
}

/**
 * What a row becomes in the pantry: grams when known, else one item ("pcs") so the user can
 * fix the amount later. Unknown barcodes have no food link yet.
 */
export function rowToPantryInput(row: ScanRow): PantryItemInput {
  const base = {
    name: row.name.trim(),
    food_id: row.food_id,
    category: row.category,
    expiration_date: row.expiration_date,
  };
  return row.grams !== null
    ? { ...base, quantity: row.grams, unit: 'g', grams: row.grams }
    : { ...base, quantity: row.count, unit: 'pcs', grams: null };
}

/** One known-food scan as a pantry item: a single package with the default expiry. */
export function foodToPantryInput(
  food: { id: string; name: string },
  grams: number,
  today: IsoDate,
): PantryItemInput {
  const category = guessCategory(food.name);
  return {
    name: food.name,
    food_id: food.id,
    quantity: round1(grams),
    unit: 'g',
    grams: round1(grams),
    category,
    expiration_date: defaultExpiry(category, today),
  };
}

/** The pantry form's limit for one item. */
export const MAX_PANTRY_GRAMS = 9999;

/** Grams typed for a pantry amount: a number above 0 and up to MAX_PANTRY_GRAMS, else null. */
export function parsePantryGrams(text: string): number | null {
  const clean = text.trim().replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(clean)) return null;
  const value = Number(clean);
  return value > 0 && value <= MAX_PANTRY_GRAMS ? round1(value) : null;
}
