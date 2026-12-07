import type { FoodId, Macros } from '@/types/api';
import type { MealType } from '@/types/food';

export interface RecipeIngredient {
  id: string;
  food_id: FoodId;
  food_name: string;
  /** Grams for the whole recipe. */
  grams: number;
}

/** One cooking-mode step. `minutes` is the step timer, null when the step has none. */
export interface RecipeStep {
  text: string;
  minutes: number | null;
}

export interface Recipe {
  id: string;
  name: string;
  servings: number;
  minutes: number;
  steps: RecipeStep[];
  ingredients: RecipeIngredient[];
  /** Salt, oil, spices and the like, shown as written and never checked against the pantry. */
  staples: string[];
  source_name: string | null;
  source_url: string | null;
  /** Per serving, from ingredients plus staple foods. Unknown nutrient values count as 0. */
  per_serving: Macros;
}

/** Cook the whole batch, eat some now; the rest goes to the pantry as leftovers. */
export type CookRecipeRequest = {
  recipe_id: string;
  servings_made: number;
  servings_eaten: number;
  meal?: MealType | null;
};

export type EatLeftoversRequest = {
  pantry_item_id: string;
  servings: number;
  meal?: MealType | null;
};

/** One row of recipe_logs: a cooked batch, newest first in lists. */
export interface RecipeLog {
  id: string;
  recipe_id: string;
  recipe_name: string;
  cooked_at: string;
  servings_made: number;
  servings_eaten: number;
}

export type RecipeService = {
  listRecipes(): Promise<Recipe[]>;
  /**
   * log_cooked_recipe: takes the whole batch out of the pantry, logs the servings eaten and
   * adds the rest as a leftovers pantry item. Resolves to the new recipe_logs id.
   */
  cookRecipe(request: CookRecipeRequest): Promise<string>;
  /** eat_leftovers: logs servings from a leftovers pantry item and takes them off it. */
  eatLeftovers(request: EatLeftoversRequest): Promise<void>;
  /**
   * undo_cooked_recipe: right after cooking (15 minutes, leftovers untouched), puts back what the
   * cook took from the pantry and soft-deletes the cook and its food logs.
   */
  undoCook(recipeLogId: string): Promise<void>;
  /** The user's cooking history, newest first, soft-deleted rows left out. */
  listRecipeLogs(limit?: number): Promise<RecipeLog[]>;
};
