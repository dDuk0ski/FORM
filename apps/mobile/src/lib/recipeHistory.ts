import { matchRecipe, pantryStock } from '@/lib/recipes';
import type { PantryItem } from '@/types/pantry';
import type { Recipe, RecipeLog } from '@/types/recipe';

export type HistoryRow = { recipe: Recipe; cooks: number; makeable: boolean; missing: number };

/**
 * One row per recipe the user has cooked: the ones the pantry covers in full first, then the
 * rest; most recently cooked first within each. `logs` is newest first, as the service returns.
 */
export function historyRows(
  logs: RecipeLog[],
  recipes: Recipe[],
  items: PantryItem[],
): HistoryRow[] {
  const byId = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const stock = pantryStock(items);
  const rows = new Map<string, HistoryRow>();
  for (const log of logs) {
    const existing = rows.get(log.recipe_id);
    if (existing) {
      existing.cooks += 1;
      continue;
    }
    const recipe = byId.get(log.recipe_id);
    if (!recipe) continue;
    const match = matchRecipe(recipe, stock);
    rows.set(log.recipe_id, {
      recipe,
      cooks: 1,
      makeable: match.makeable,
      missing: match.total - match.haveCount,
    });
  }
  const ordered = [...rows.values()];
  // Stable sort keeps the newest-first order inside each group.
  return ordered.sort((a, b) => Number(b.makeable) - Number(a.makeable));
}
