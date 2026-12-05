import { addDays, nowUtcIso, todayLocal } from '@/lib/dates';
import { recipesFixture } from '@/mocks/recipes';
import type { RecipeLog, RecipeService } from '@/types/recipe';

import { pantry } from './pantry';
import { RecipeServiceError } from './recipes.supabase';

const delay = () => new Promise((resolve) => setTimeout(resolve, 300));

// In memory, like the mock pantry: resets on app reload.
let logs: RecipeLog[] = [];

function findRecipe(id: string) {
  const recipe = recipesFixture.find((item) => item.id === id);
  if (!recipe) {
    throw new RecipeServiceError('cook_failed', 'Recipe not found');
  }
  return recipe;
}

// Mock of log_cooked_recipe and eat_leftovers. Same rules: the whole batch leaves the pantry,
// earliest expiry first and all or nothing; the rest becomes a leftovers pantry item. It does
// not write food logs: the mock /today numbers are a fixture anyway.
export const mockRecipes: RecipeService = {
  async listRecipes() {
    await delay();
    return recipesFixture;
  },

  async cookRecipe({ recipe_id, servings_made, servings_eaten }) {
    await delay();
    const recipe = findRecipe(recipe_id);
    if (servings_eaten < 0 || servings_eaten > servings_made) {
      throw new RecipeServiceError(
        'cook_failed',
        'Servings eaten must be between zero and servings made',
      );
    }
    const items = await pantry.list();
    const plan: { id: string; grams: number; quantity: number }[] = [];
    for (const ingredient of recipe.ingredients) {
      let needed = (ingredient.grams * servings_made) / recipe.servings;
      const rows = items
        .filter((item) => item.food_id === ingredient.food_id && (item.grams ?? 0) > 0)
        .sort((a, b) => (a.expiration_date ?? '9999').localeCompare(b.expiration_date ?? '9999'));
      const available = rows.reduce((sum, item) => sum + (item.grams ?? 0), 0);
      if (available < needed) {
        throw new RecipeServiceError('cook_failed', 'Insufficient pantry stock');
      }
      for (const row of rows) {
        if (needed <= 0) break;
        const take = Math.min(row.grams ?? 0, needed);
        const before = row.grams ?? 0;
        // quantity is in the item's own unit, so it shrinks in step with grams
        plan.push({
          id: row.id,
          grams: before - take,
          quantity: Math.round(((row.quantity * (before - take)) / before) * 100) / 100,
        });
        needed -= take;
      }
    }
    for (const { id, grams, quantity } of plan) {
      // used up items are removed, like log_cooked_recipe does
      await (grams < 0.05
        ? pantry.remove(id)
        : pantry.update(id, { grams: Math.round(grams * 10) / 10, quantity }));
    }

    const log: RecipeLog = {
      id: `log-${Date.now()}`,
      recipe_id,
      recipe_name: recipe.name,
      cooked_at: nowUtcIso(),
      servings_made,
      servings_eaten,
    };
    logs = [log, ...logs];
    if (servings_made > servings_eaten) {
      await pantry.add({
        name: `${recipe.name} (leftovers)`,
        quantity: servings_made - servings_eaten,
        unit: 'pcs',
        expiration_date: addDays(todayLocal(), 4),
        category: 'leftovers',
        grams: null,
        food_id: null,
        recipe_log_id: log.id,
      });
    }
    return log.id;
  },

  async eatLeftovers({ pantry_item_id, servings }) {
    await delay();
    const item = (await pantry.list()).find((row) => row.id === pantry_item_id);
    if (!item?.recipe_log_id) {
      throw new RecipeServiceError('cook_failed', 'Leftovers not found');
    }
    if (servings <= 0 || servings > item.quantity) {
      throw new RecipeServiceError(
        'cook_failed',
        'Servings must be between one and the servings left',
      );
    }
    logs = logs.map((log) =>
      log.id === item.recipe_log_id
        ? { ...log, servings_eaten: log.servings_eaten + servings }
        : log,
    );
    const left = item.quantity - servings;
    await (left > 0 ? pantry.update(item.id, { quantity: left }) : pantry.remove(item.id));
  },

  async listRecipeLogs(limit = 30) {
    await delay();
    return logs.slice(0, limit);
  },
};
