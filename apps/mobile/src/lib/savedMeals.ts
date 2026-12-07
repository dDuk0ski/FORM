import type { IsoDateTime } from '@/types/api';
import type { FoodLogEntry, FoodMacros, MacroTotals, MealType, NewFoodLog } from '@/types/food';
import type { SavedMeal, SavedMealInput, SavedMealItem } from '@/types/savedMeal';

import {
  MAX_TOTAL_GRAMS,
  MIN_GRAMS,
  defaultMeal,
  round1,
  scaleMacros,
  sumMacros,
} from './nutrition';

// Saved meals, pure: building one from a logged meal, checking the builder, and turning a
// saved meal into food_logs rows. Logging a saved meal writes one row per item with source
// 'manual', so the pantry trigger takes each item out like any other log.

export const MAX_SAVED_MEAL_NAME = 60;
export const MAX_SAVED_MEAL_ITEMS = 30;

/** One food in the builder, as the person sees it. */
export interface SavedMealDraftItem {
  /** Stable key for the list on screen; not saved. */
  key: string;
  food_id: string;
  food_name: string;
  /** Typed text, so a half-typed number is kept as is. */
  grams: string;
  /** Per 100 g, to show the item's calories while editing. Null when unknown. */
  macros_per_100g: FoodMacros | null;
}

export type SavedMealErrors = {
  name?: string;
  items?: string;
  /** By draft item key. */
  grams?: Record<string, string>;
};

/** Breakfast, Lunch, Dinner, Snack → the name suggested when saving a logged meal. */
export function suggestedName(meal: MealType): string {
  const label = { breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner', snack: 'snack' }[meal];
  return `My ${label}`;
}

/** The foods logged at one meal, in the order they were logged, as builder items. */
export function draftFromEntries(
  entries: readonly FoodLogEntry[],
  meal: MealType,
): SavedMealDraftItem[] {
  return entries
    .filter((entry) => entry.meal === meal)
    .map((entry) => ({
      key: entry.id,
      food_id: entry.food_id,
      food_name: entry.food_name,
      grams: String(round1(entry.grams)),
      macros_per_100g: per100g(entry.nutrients, entry.grams),
    }));
}

/** Back from an amount's nutrients to per 100 g. */
function per100g(nutrients: FoodMacros, grams: number): FoodMacros | null {
  if (grams <= 0) return null;
  const scale = (value: number | null) => (value === null ? null : (value * 100) / grams);
  return {
    kcal: scale(nutrients.kcal),
    protein_g: scale(nutrients.protein_g),
    carb_g: scale(nutrients.carb_g),
    fat_g: scale(nutrients.fat_g),
  };
}

/** A saved meal's items as builder items, for editing it. */
export function draftFromSavedMeal(saved: SavedMeal): SavedMealDraftItem[] {
  return saved.items.map((item, index) => ({
    key: `${saved.id}-${index}`,
    food_id: item.food_id,
    food_name: item.food_name,
    grams: String(round1(item.grams)),
    macros_per_100g: per100g(item.nutrients, item.grams),
  }));
}

function parseGramsText(text: string): number | null {
  const trimmed = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  return Number(trimmed);
}

/** Check the builder. Returns what to save, or the errors to show. */
export function validateSavedMeal(draft: {
  id: string;
  name: string;
  meal: MealType | null;
  items: readonly SavedMealDraftItem[];
}): { ok: true; input: SavedMealInput } | { ok: false; errors: SavedMealErrors } {
  const errors: SavedMealErrors = {};
  const name = draft.name.trim().replace(/\s+/g, ' ');
  if (name === '') errors.name = 'Give the meal a name.';
  else if (name.length > MAX_SAVED_MEAL_NAME)
    errors.name = `Keep the name under ${MAX_SAVED_MEAL_NAME} characters.`;

  if (draft.items.length === 0) errors.items = 'Add at least one food.';
  else if (draft.items.length > MAX_SAVED_MEAL_ITEMS)
    errors.items = `A saved meal can hold up to ${MAX_SAVED_MEAL_ITEMS} foods.`;

  const items: SavedMealInput['items'] = [];
  for (const item of draft.items) {
    const grams = parseGramsText(item.grams);
    if (grams === null || grams < MIN_GRAMS || grams > MAX_TOTAL_GRAMS) {
      errors.grams = {
        ...errors.grams,
        [item.key]: `Enter ${MIN_GRAMS} to ${MAX_TOTAL_GRAMS} g.`,
      };
    } else {
      items.push({ food_id: item.food_id, grams: round1(grams) });
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, input: { id: draft.id, name, meal: draft.meal, items } };
}

/** The meal slot a saved meal is logged into: its own, else the one for the time of day. */
export function mealSlotFor(saved: Pick<SavedMeal, 'meal'>, now: Date = new Date()): MealType {
  return saved.meal ?? defaultMeal(now);
}

/** One food_logs row per item, in order. Ids come from `newId` so a retry can reuse them. */
export function buildSavedMealLogs(
  saved: Pick<SavedMeal, 'items'>,
  meal: MealType,
  loggedAt: IsoDateTime,
  newId: () => string,
): NewFoodLog[] {
  return saved.items.map((item) => ({
    id: newId(),
    food_id: item.food_id,
    logged_at: loggedAt,
    grams: item.grams,
    meal,
    source: 'manual',
    serving_label: null,
    serving_quantity: null,
  }));
}

/** Totals of a saved meal; unknown values are left out and flagged, never counted as 0. */
export function savedMealTotals(items: readonly Pick<SavedMealItem, 'nutrients'>[]): MacroTotals {
  return sumMacros(items.map((item) => item.nutrients));
}

/** Totals while building: items with a valid gram amount only. */
export function draftTotals(items: readonly SavedMealDraftItem[]): MacroTotals {
  return sumMacros(
    items.flatMap((item) => {
      const grams = parseGramsText(item.grams);
      if (grams === null || item.macros_per_100g === null) return [];
      return [scaleMacros(item.macros_per_100g, grams)];
    }),
  );
}

/** "Oats, whey, banana" — the first few food names, for a one-line summary. */
export function itemSummary(items: readonly { food_name: string }[], max = 3): string {
  const names = items.map((item) => item.food_name.split(',')[0]!.trim());
  if (names.length <= max) return names.join(', ');
  return `${names.slice(0, max).join(', ')} +${names.length - max} more`;
}
