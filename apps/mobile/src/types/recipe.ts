import type { FoodId } from '@/types/api';

export interface RecipeIngredient {
  id: string;
  food_id: FoodId;
  food_name: string;
  grams: number;
}

export interface Recipe {
  id: string;
  name: string;
  servings: number;
  steps: string[];
  minutes: number;
  seeded: boolean;
  ingredients: RecipeIngredient[];
}

export type CookRecipeRequest = {
  recipe_id: string;
  servings: number;
  meal?: 'breakfast' | 'lunch' | 'dinner' | 'snack' | null;
};
