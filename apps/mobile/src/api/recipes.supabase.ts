import type { SupabaseClient } from '@supabase/supabase-js';

import type {
  CookRecipeRequest,
  Recipe,
  RecipeIngredient,
} from '@/types/recipe';

export type RecipeClient = Pick<SupabaseClient, 'from' | 'rpc'>;

export class RecipeServiceError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'RecipeServiceError';
    this.code = code;
  }
}

interface DbError {
  code?: string;
  message: string;
}

interface RecipeRow {
  id: string;
  name: string;
  servings: number;
  steps: unknown;
  minutes: number;
  seeded: boolean;
}

interface IngredientRow {
  id: string;
  food_id: string;
  grams: number | string;
}

interface FoodNameRow {
  id: string;
  name: string;
}

function fail(error: DbError, fallback: string): never {
  if (error.code === '42501' || error.code === '23502') {
    throw new RecipeServiceError(
      'not_ready',
      'Recipe access is not available yet. Please sign in and try again.',
    );
  }

  throw new RecipeServiceError('request_failed', fallback);
}

function toRecipeSteps(value: unknown): string[] {
  if (!Array.isArray(value) || !value.every((step) => typeof step === 'string')) {
    throw new RecipeServiceError(
      'invalid_recipe',
      'A recipe contains instructions the app cannot display.',
    );
  }

  return value;
}

export function createSupabaseRecipeService(client: RecipeClient) {
  return {
    async listRecipes(): Promise<Recipe[]> {
      const { data, error } = await client
        .from('recipes')
        .select('id, name, servings, steps, minutes, seeded')
        .order('name', { ascending: true });

      if (error) {
        fail(error, 'Recipes could not be loaded.');
      }

      const rows = (data ?? []) as unknown as RecipeRow[];

      const recipes = await Promise.all(
        rows.map(async (row) => {
          const { data: ingredientData, error: ingredientError } = await client
            .from('recipe_ingredients')
            .select('id, food_id, grams')
            .eq('recipe_id', row.id);

          if (ingredientError) {
            fail(ingredientError, 'Recipe ingredients could not be loaded.');
          }

          const ingredients = (ingredientData ?? []) as unknown as IngredientRow[];
          const foodIds = [...new Set(ingredients.map((item) => item.food_id))];

          const { data: foodData, error: foodError } = foodIds.length
            ? await client.from('foods').select('id, name').in('id', foodIds)
            : { data: [], error: null };

          if (foodError) {
            fail(foodError, 'Food names for a recipe could not be loaded.');
          }

          const foods = (foodData ?? []) as unknown as FoodNameRow[];
          const names = new Map(foods.map((food) => [food.id, food.name]));

          const mappedIngredients: RecipeIngredient[] = ingredients.map((item) => {
            const grams = Number(item.grams);
            const foodName = names.get(item.food_id);

            if (!Number.isFinite(grams) || !foodName) {
              throw new RecipeServiceError(
                'invalid_recipe',
                'A recipe contains an invalid or unavailable ingredient.',
              );
            }

            return {
              id: item.id,
              food_id: item.food_id,
              food_name: foodName,
              grams,
            };
          });

          return {
            id: row.id,
            name: row.name,
            servings: row.servings,
            steps: toRecipeSteps(row.steps),
            minutes: row.minutes,
            seeded: row.seeded,
            ingredients: mappedIngredients,
          };
        }),
      );

      return recipes;
    },

    async cookRecipe(request: CookRecipeRequest): Promise<void> {
      const { error } = await client.rpc('cook_recipe', {
        p_recipe_id: request.recipe_id,
        p_servings: request.servings,
        p_meal: request.meal ?? null,
      });

      if (error) {
        fail(error, 'The recipe could not be cooked.');
      }
    },
  };
}
