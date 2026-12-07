import type { FoodId, IsoDateTime } from './api';
import type { FoodMacros, MealType } from './food';

// Saved meals: a named group of foods with grams ("my usual breakfast"), logged in one tap.
// A logging shortcut, not a recipe: no steps, no servings. Tables saved_meals and
// saved_meal_items (supabase/migrations/20261207120000_user_foods_and_saved_meals.sql).

export interface SavedMealItem {
  food_id: FoodId;
  food_name: string;
  grams: number;
  /** For `grams`, from the food's per-100 g values; null where unknown. */
  nutrients: FoodMacros;
}

export interface SavedMeal {
  id: string;
  name: string;
  /** The meal it is usually eaten at. Null: logged at the meal for the time of day. */
  meal: MealType | null;
  created_at: IsoDateTime;
  items: SavedMealItem[];
}

/** What the app sends to create or edit a saved meal. Items replace the old list. */
export interface SavedMealInput {
  /** Made on the device for a new meal, so a retried save does not make two. */
  id: string;
  name: string;
  meal: MealType | null;
  items: { food_id: FoodId; grams: number }[];
}

export interface SavedMealService {
  /** The user's saved meals that are not archived, oldest first. */
  list(): Promise<SavedMeal[]>;
  /** Create (new id) or edit (existing id): name, default meal and the whole item list. */
  save(input: SavedMealInput): Promise<void>;
  /** Hides it from every list. Past logs made from it are not touched. */
  archive(id: string): Promise<void>;
}
