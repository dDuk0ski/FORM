import { MlApiError } from '@/api/ml';
import type { GapCloserSuggestion, MealSize } from '@/types/api';
import type { MealType, NewFoodLog } from '@/types/food';

import { nowUtcIso } from './dates';
import { defaultMeal, newEntryId } from './nutrition';
import { shortFoodName } from './recipes';

export const MEAL_SIZES: { value: MealSize; label: string }[] = [
  { value: 'snack', label: 'Snack' },
  { value: 'meal', label: 'Meal' },
  { value: 'rest_of_day', label: 'Rest of day' },
];

const NUTRIENT_NAMES: Record<string, string> = {
  kcal: 'calories',
  protein_g: 'protein',
  carb_g: 'carbs',
  fat_g: 'fat',
};

export function nutrientName(key: string): string {
  return NUTRIENT_NAMES[key] ?? key;
}

/** "22 g more protein" or "300 kcal more". */
export function shortfallAmount(nutrient: string, amount: number): string {
  const rounded = Math.round(amount);
  return nutrient === 'kcal' ? `${rounded} kcal more` : `${rounded} g more ${nutrientName(nutrient)}`;
}

/** "chicken breast", "chicken breast or tuna", "chicken breast, tuna or lentils". */
export function orList(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
}

/**
 * A suggestion's foods as a dish name people would say: "Greek yogurt & chicken breast",
 * "Oats, banana & peanut butter". Preparation words and USDA qualifiers are dropped.
 */
export function mealName(names: string[]): string {
  const words = names.map((name, index) => {
    const short = (shortFoodName(name).split(',')[0] ?? name).trim();
    return index === 0 ? short : short.charAt(0).toLowerCase() + short.slice(1);
  });
  if (words.length <= 1) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} & ${words[words.length - 1]}`;
}

/** Below this the day is done and there is nothing to suggest (as the service decides). */
export function targetsHit(remaining: { kcal: number; protein_g: number }): boolean {
  return remaining.kcal < 50 && remaining.protein_g < 5;
}

/** Which meal a logged suggestion goes under: a snack is a snack, otherwise by time of day. */
export function mealForSize(size: MealSize, now: Date = new Date()): MealType {
  return size === 'snack' ? 'snack' : defaultMeal(now);
}

/**
 * One food_logs row per item in the suggestion, in grams. Source is "predicted" because the
 * suggestion came from the service, not from the person picking a food.
 */
export function suggestionToLogs(
  suggestion: GapCloserSuggestion,
  meal: MealType,
  now: Date = new Date(),
): NewFoodLog[] {
  const loggedAt = nowUtcIso(now);
  return suggestion.items.map((item) => ({
    id: newEntryId(),
    food_id: item.food_id,
    logged_at: loggedAt,
    grams: item.grams,
    meal,
    source: 'predicted',
    serving_label: null,
    serving_quantity: null,
  }));
}

/** A message the card can show. */
export function gapCloserErrorMessage(error: Error): string {
  if (error instanceof MlApiError) {
    if (error.code === 'MODEL_NOT_READY' || error.status === 503) {
      return 'Suggestions are not ready yet. Try again later.';
    }
    if (error.status === 401) {
      return 'Sign in to get suggestions.';
    }
  }
  return 'Could not get suggestions. Check your connection and try again.';
}
