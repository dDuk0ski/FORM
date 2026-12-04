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

export type CookRecipeRequest = {
  recipe_id: string;
  servings: number;
  meal?: MealType | null;
};

export type RecipeService = {
  listRecipes(): Promise<Recipe[]>;
  /** Logs `servings` of the recipe and takes the ingredients out of the pantry (cook_recipe). */
  cookRecipe(request: CookRecipeRequest): Promise<void>;
};
