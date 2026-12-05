import type { SupabaseClient } from '@supabase/supabase-js';

import type { Macros } from '@/types/api';
import type { Recipe, RecipeLog, RecipeService, RecipeStep } from '@/types/recipe';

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
  source_name: string | null;
  source_url: string | null;
  pantry_staples: unknown;
  recipe_ingredients: {
    id: string;
    food_id: string;
    grams: number | string;
    foods: { name: string } | null;
  }[];
  recipe_staples: { food_id: string; grams: number | string }[];
}

interface MacroRow {
  food_id: string;
  kcal_per_100g: number | null;
  protein_g_per_100g: number | null;
  carb_g_per_100g: number | null;
  fat_g_per_100g: number | null;
}

const RECIPE_COLUMNS =
  'id, name, servings, steps, minutes, source_name, source_url, pantry_staples, ' +
  'recipe_ingredients(id, food_id, grams, foods(name)), recipe_staples(food_id, grams)';

function fail(error: DbError, fallback: string): never {
  if (error.code === '42501' || error.code === '23502') {
    throw new RecipeServiceError('not_ready', 'Sign in to see recipes.');
  }
  // cook_recipe raises (P0001) with its own message, e.g. "Insufficient pantry stock ...".
  if (error.code === 'P0001') {
    throw new RecipeServiceError('cook_failed', error.message);
  }
  throw new RecipeServiceError('request_failed', fallback);
}

/** Seeded steps are `{ text, minutes }`. Plain strings are accepted too. */
export function toRecipeSteps(value: unknown): RecipeStep[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((step: unknown): RecipeStep[] => {
    if (typeof step === 'string') {
      return [{ text: step, minutes: null }];
    }
    if (step && typeof step === 'object' && 'text' in step && typeof step.text === 'string') {
      const minutes = 'minutes' in step && typeof step.minutes === 'number' ? step.minutes : null;
      return [{ text: step.text, minutes }];
    }
    return [];
  });
}

function toStrings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

/** Macros per serving from per-100 g values. Unknown values count as 0. */
export function perServing(
  parts: { food_id: string; grams: number }[],
  macros: Map<string, MacroRow>,
  servings: number,
): Macros {
  const total = { kcal: 0, protein_g: 0, carb_g: 0, fat_g: 0 };
  for (const { food_id, grams } of parts) {
    const row = macros.get(food_id);
    if (!row) continue;
    total.kcal += ((row.kcal_per_100g ?? 0) * grams) / 100;
    total.protein_g += ((row.protein_g_per_100g ?? 0) * grams) / 100;
    total.carb_g += ((row.carb_g_per_100g ?? 0) * grams) / 100;
    total.fat_g += ((row.fat_g_per_100g ?? 0) * grams) / 100;
  }
  const per = (value: number) => Math.round((value / servings) * 10) / 10;
  return {
    kcal: per(total.kcal),
    protein_g: per(total.protein_g),
    carb_g: per(total.carb_g),
    fat_g: per(total.fat_g),
  };
}

export function createSupabaseRecipeService(client: RecipeClient): RecipeService {
  return {
    // Two requests in all: recipes with their ingredients, then macros for every food used.
    async listRecipes(): Promise<Recipe[]> {
      const { data, error } = await client.from('recipes').select(RECIPE_COLUMNS).order('name');
      if (error) {
        fail(error, 'Recipes could not be loaded.');
      }
      const rows = (data ?? []) as unknown as RecipeRow[];

      const foodIds = [
        ...new Set(
          rows.flatMap((row) => [
            ...row.recipe_ingredients.map((item) => item.food_id),
            ...row.recipe_staples.map((item) => item.food_id),
          ]),
        ),
      ];
      const { data: macroData, error: macroError } = foodIds.length
        ? await client
            .from('food_macros')
            .select('food_id, kcal_per_100g, protein_g_per_100g, carb_g_per_100g, fat_g_per_100g')
            .in('food_id', foodIds)
        : { data: [], error: null };
      if (macroError) {
        fail(macroError, 'Recipe nutrition could not be loaded.');
      }
      const macros = new Map(((macroData ?? []) as MacroRow[]).map((row) => [row.food_id, row]));

      return rows.map((row) => {
        const ingredients = row.recipe_ingredients.map((item) => ({
          id: item.id,
          food_id: item.food_id,
          food_name: item.foods?.name ?? 'Unknown food',
          grams: Number(item.grams),
        }));
        const stapleFoods = row.recipe_staples.map((item) => ({
          food_id: item.food_id,
          grams: Number(item.grams),
        }));
        return {
          id: row.id,
          name: row.name,
          servings: row.servings,
          minutes: row.minutes,
          steps: toRecipeSteps(row.steps),
          ingredients,
          staples: toStrings(row.pantry_staples),
          source_name: row.source_name,
          source_url: row.source_url,
          per_serving: perServing([...ingredients, ...stapleFoods], macros, row.servings),
        };
      });
    },

    async cookRecipe(request) {
      const { data, error } = await client.rpc('log_cooked_recipe', {
        p_recipe_id: request.recipe_id,
        p_servings_made: request.servings_made,
        p_servings_eaten: request.servings_eaten,
        p_meal: request.meal ?? null,
      });
      if (error) {
        fail(error, 'The recipe could not be logged.');
      }
      return data as string;
    },

    async eatLeftovers(request) {
      const { error } = await client.rpc('eat_leftovers', {
        p_pantry_item_id: request.pantry_item_id,
        p_servings: request.servings,
        p_meal: request.meal ?? null,
      });
      if (error) {
        fail(error, 'The leftovers could not be logged.');
      }
    },

    async undoCook(recipeLogId) {
      const { error } = await client.rpc('undo_cooked_recipe', { p_recipe_log_id: recipeLogId });
      if (error) {
        fail(error, 'That could not be undone.');
      }
    },

    async listRecipeLogs(limit = 30): Promise<RecipeLog[]> {
      const { data, error } = await client
        .from('recipe_logs')
        .select('id, recipe_id, cooked_at, servings_made, servings_eaten, recipes(name)')
        .is('deleted_at', null)
        .order('cooked_at', { ascending: false })
        .limit(limit);
      if (error) {
        fail(error, 'Your cooking history could not be loaded.');
      }
      const rows = (data ?? []) as unknown as (Omit<RecipeLog, 'recipe_name'> & {
        recipes: { name: string } | null;
      })[];
      return rows.map(({ recipes, ...row }) => ({
        ...row,
        recipe_name: recipes?.name ?? 'Recipe',
      }));
    },
  };
}
