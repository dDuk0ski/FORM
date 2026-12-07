import type { SupabaseClient } from '@supabase/supabase-js';

import { nowUtcIso } from '@/lib/dates';
import { parseMeal, scaleMacros } from '@/lib/nutrition';
import type { FoodMacros } from '@/types/food';
import type { SavedMeal, SavedMealInput, SavedMealService } from '@/types/savedMeal';

import { FoodServiceError } from './foods.types';

// Saved meals in Supabase (supabase/migrations/20261207120000_user_foods_and_saved_meals.sql):
//   list     saved_meals (not archived) with saved_meal_items and each food's name, then the
//            foods' per-100 g macros from food_macros, scaled to each item's grams
//   save     rpc save_saved_meal: name, default meal and the whole item list in one transaction
//   archive  saved_meals.archived_at
// RLS limits every row to the signed-in user; the app never sends user_id.

export type SavedMealsClient = Pick<SupabaseClient, 'from' | 'rpc'>;

type Numeric = number | string | null;

interface MealRow {
  id: string;
  name: string;
  meal: string | null;
  created_at: string;
  saved_meal_items: {
    food_id: string;
    grams: Numeric;
    position: number;
    foods: { name: string } | null;
  }[];
}

interface MacroRow {
  food_id: string;
  kcal_per_100g: Numeric;
  protein_g_per_100g: Numeric;
  carb_g_per_100g: Numeric;
  fat_g_per_100g: Numeric;
}

const num = (value: Numeric): number | null => {
  if (value === null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const UNKNOWN: FoodMacros = { kcal: null, protein_g: null, carb_g: null, fat_g: null };

function fail(error: { code?: string }, fallback: string): never {
  if (error.code === '42501' || error.code === '23502') {
    throw new FoodServiceError('not_ready', 'Saving to your account is not available yet.');
  }
  throw new FoodServiceError('request_failed', fallback);
}

export function createSupabaseSavedMealService(client: SavedMealsClient): SavedMealService {
  return {
    async list(): Promise<SavedMeal[]> {
      const meals = await client
        .from('saved_meals')
        .select(
          'id, name, meal, created_at, saved_meal_items(food_id, grams, position, foods(name))',
        )
        .is('archived_at', null)
        .order('created_at', { ascending: true });
      if (meals.error) fail(meals.error, 'Your saved meals could not be loaded.');
      const rows = (meals.data ?? []) as unknown as MealRow[];

      const foodIds = [
        ...new Set(rows.flatMap((row) => row.saved_meal_items.map((i) => i.food_id))),
      ];
      const macros = new Map<string, FoodMacros>();
      if (foodIds.length > 0) {
        const result = await client
          .from('food_macros')
          .select('food_id, kcal_per_100g, protein_g_per_100g, carb_g_per_100g, fat_g_per_100g')
          .in('food_id', foodIds);
        if (result.error) fail(result.error, 'Your saved meals could not be loaded.');
        for (const row of (result.data ?? []) as MacroRow[]) {
          macros.set(row.food_id, {
            kcal: num(row.kcal_per_100g),
            protein_g: num(row.protein_g_per_100g),
            carb_g: num(row.carb_g_per_100g),
            fat_g: num(row.fat_g_per_100g),
          });
        }
      }

      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        meal: parseMeal(row.meal) ?? null,
        created_at: row.created_at,
        items: [...row.saved_meal_items]
          .sort((a, b) => a.position - b.position)
          .flatMap((item) => {
            const grams = num(item.grams);
            if (grams === null) return [];
            return [
              {
                food_id: item.food_id,
                food_name: item.foods?.name ?? 'Food',
                grams,
                nutrients: scaleMacros(macros.get(item.food_id) ?? UNKNOWN, grams),
              },
            ];
          }),
      }));
    },

    async save(input: SavedMealInput): Promise<void> {
      const { error } = await client.rpc('save_saved_meal', {
        p_id: input.id,
        p_name: input.name,
        p_meal: input.meal,
        p_items: input.items,
      });
      if (error) fail(error, 'That meal could not be saved.');
    },

    async archive(id: string): Promise<void> {
      const { error } = await client
        .from('saved_meals')
        .update({ archived_at: nowUtcIso() })
        .eq('id', id)
        .is('archived_at', null);
      if (error) fail(error, 'That meal could not be removed.');
    },
  };
}
