import { MlApiError } from '@/api/ml';
import type { GapCloserSuggestion, MealSize } from '@/types/api';
import type { MealType, NewFoodLog } from '@/types/food';

import { nowUtcIso } from './dates';
import { defaultMeal, newEntryId } from './nutrition';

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

/** A message the card can show. The service answers 503 MODEL_NOT_READY until the solver lands. */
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
