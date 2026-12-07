import AsyncStorage from '@react-native-async-storage/async-storage';

import { nowUtcIso } from '@/lib/dates';
import { scaleMacros } from '@/lib/nutrition';
import type { SavedMeal, SavedMealInput, SavedMealService } from '@/types/savedMeal';

import { mockFoodService } from './foods.mock';
import { FoodServiceError } from './foods.types';

// Saved meals ON THIS DEVICE ONLY (AsyncStorage), for mock mode. Rows hold food ids and grams
// like saved_meal_items; names and nutrients are joined from the food on every read.

export const SAVED_MEALS_STORAGE_KEY = 'form.mock.saved_meals.v1';

interface StoredSavedMeal extends SavedMealInput {
  created_at: string;
  archived_at: string | null;
}

async function readAll(): Promise<StoredSavedMeal[]> {
  const raw = await AsyncStorage.getItem(SAVED_MEALS_STORAGE_KEY);
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredSavedMeal[]) : [];
  } catch {
    return [];
  }
}

async function writeAll(rows: StoredSavedMeal[]): Promise<void> {
  await AsyncStorage.setItem(SAVED_MEALS_STORAGE_KEY, JSON.stringify(rows));
}

export const mockSavedMealService: SavedMealService = {
  async list(): Promise<SavedMeal[]> {
    const rows = (await readAll()).filter((row) => row.archived_at === null);
    const meals: SavedMeal[] = [];
    for (const row of rows) {
      const items: SavedMeal['items'] = [];
      for (const item of row.items) {
        const food = await mockFoodService.getFood(item.food_id);
        if (!food) continue;
        items.push({
          food_id: item.food_id,
          food_name: food.name,
          grams: item.grams,
          nutrients: scaleMacros(food.macros_per_100g, item.grams),
        });
      }
      meals.push({ id: row.id, name: row.name, meal: row.meal, created_at: row.created_at, items });
    }
    return meals;
  },

  async save(input: SavedMealInput): Promise<void> {
    if (input.items.length === 0) {
      throw new FoodServiceError('request_failed', 'A saved meal needs at least one food.');
    }
    const rows = await readAll();
    const existing = rows.find((row) => row.id === input.id);
    const row: StoredSavedMeal = {
      ...input,
      created_at: existing?.created_at ?? nowUtcIso(),
      archived_at: existing?.archived_at ?? null,
    };
    await writeAll(existing ? rows.map((r) => (r.id === input.id ? row : r)) : [...rows, row]);
  },

  async archive(id: string): Promise<void> {
    const rows = await readAll();
    await writeAll(
      rows.map((row) =>
        row.id === id && row.archived_at === null ? { ...row, archived_at: nowUtcIso() } : row,
      ),
    );
  },
};
