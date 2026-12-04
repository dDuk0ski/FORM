import { recipesFixture } from '@/mocks/recipes';
import type { RecipeService } from '@/types/recipe';

import { pantry } from './pantry';
import { RecipeServiceError } from './recipes.supabase';

const delay = () => new Promise((resolve) => setTimeout(resolve, 300));

// Mock of the recipes tables and cook_recipe. Cooking takes the scaled ingredient grams out of
// the mock pantry, earliest expiry first, and fails like cook_recipe when there is not enough.
// It does not write a food log: the mock /today numbers are a fixture anyway.
export const mockRecipes: RecipeService = {
  async listRecipes() {
    await delay();
    return recipesFixture;
  },

  async cookRecipe({ recipe_id, servings }) {
    await delay();
    const recipe = recipesFixture.find((item) => item.id === recipe_id);
    if (!recipe) {
      throw new RecipeServiceError('cook_failed', 'Recipe not found');
    }
    const items = await pantry.list();
    const plan: { id: string; grams: number }[] = [];
    for (const ingredient of recipe.ingredients) {
      let needed = (ingredient.grams * servings) / recipe.servings;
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
        plan.push({ id: row.id, grams: (row.grams ?? 0) - take });
        needed -= take;
      }
    }
    for (const { id, grams } of plan) {
      const left = Math.round(grams * 10) / 10;
      await (left > 0 ? pantry.update(id, { grams: left, quantity: left }) : pantry.remove(id));
    }
  },
};
