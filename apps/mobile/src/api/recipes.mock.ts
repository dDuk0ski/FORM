import { addDays, nowUtcIso, todayLocal } from '@/lib/dates';
import { recipesFixture } from '@/mocks/recipes';
import type { PantryItem } from '@/types/pantry';
import type { RecipeLog, RecipeService } from '@/types/recipe';

import { pantry } from './pantry';
import { RecipeServiceError } from './recipes.supabase';

const delay = () => new Promise((resolve) => setTimeout(resolve, 300));

// In memory, like the mock pantry: resets on app reload.
let logs: RecipeLog[] = [];
// What each cook took, for undo: the row as it was, and whether cooking used it up.
type Take = { before: PantryItem; removed: boolean; grams: number; quantity: number };
const takes = new Map<string, { at: number; eaten: number; rows: Take[] }>();
const UNDO_MS = 15 * 60 * 1000;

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
    const plan: { row: PantryItem; grams: number; quantity: number }[] = [];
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
          row,
          grams: before - take,
          quantity: Math.round(((row.quantity * (before - take)) / before) * 100) / 100,
        });
        needed -= take;
      }
    }
    const taken: Take[] = [];
    for (const { row, grams, quantity } of plan) {
      // used up items are removed, like log_cooked_recipe does
      const removed = grams < 0.05;
      const after = { grams: Math.round(grams * 10) / 10, quantity };
      await (removed ? pantry.remove(row.id) : pantry.update(row.id, after));
      taken.push({
        before: row,
        removed,
        grams: (row.grams ?? 0) - (removed ? 0 : after.grams),
        quantity: row.quantity - (removed ? 0 : after.quantity),
      });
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
    takes.set(log.id, { at: Date.now(), eaten: servings_eaten, rows: taken });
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

  async undoCook(recipeLogId) {
    await delay();
    const log = logs.find((row) => row.id === recipeLogId);
    const taken = takes.get(recipeLogId);
    if (!log || !taken) {
      throw new RecipeServiceError('cook_failed', 'Cooking log not found');
    }
    if (Date.now() - taken.at > UNDO_MS) {
      throw new RecipeServiceError('cook_failed', 'Too late to undo: edit the food log instead');
    }
    // eat_leftovers raises servings_eaten, so a change means some leftovers were eaten
    if (log.servings_eaten !== taken.eaten) {
      throw new RecipeServiceError(
        'cook_failed',
        'Leftovers already eaten: edit the food log instead',
      );
    }
    const items = await pantry.list();
    const leftovers = items.find((item) => item.recipe_log_id === recipeLogId);
    for (const take of taken.rows) {
      const current = items.find((item) => item.id === take.before.id);
      if (current && !take.removed) {
        await pantry.update(current.id, {
          grams: (current.grams ?? 0) + take.grams,
          quantity: current.quantity + take.quantity,
        });
      } else {
        const { id: _id, user_id: _userId, ...input } = take.before;
        await pantry.add(input);
      }
    }
    if (leftovers) await pantry.remove(leftovers.id);
    logs = logs.filter((row) => row.id !== recipeLogId);
    takes.delete(recipeLogId);
  },

  async listRecipeLogs(limit = 30) {
    await delay();
    return logs.slice(0, limit);
  },
};
