import { daysBetween } from '@/lib/dates';
import { nutrientLabel } from '@/lib/dailyNutrients';
import { matchRecipe, pantryStock } from '@/lib/recipes';
import type { IsoDate, MicronutrientFlag } from '@/types/api';
import type { PantryItem } from '@/types/pantry';
import type { Recipe } from '@/types/recipe';

export type BriefChip = { key: string; label: string; tone: 'expiry' | 'nutrient' };

/** "today", "tomorrow", "in 2 days". */
export function expiresIn(days: number): string {
  if (days <= 0) return 'today';
  if (days === 1) return 'tomorrow';
  return `in ${days} days`;
}

/**
 * Chips for the "Today's brief" card: the pantry item that expires first (within 2 days, not
 * already expired) and the lowest micronutrient this week. At most one of each.
 */
export function briefChips(
  items: PantryItem[],
  flags: MicronutrientFlag[],
  today: IsoDate,
): BriefChip[] {
  const chips: BriefChip[] = [];
  const expiring = items
    .filter((item) => item.expiration_date && item.quantity > 0)
    .map((item) => ({ item, days: daysBetween(today, item.expiration_date!) }))
    .filter(({ days }) => days >= 0 && days <= 2)
    .sort((a, b) => a.days - b.days || a.item.name.localeCompare(b.item.name));
  const first = expiring[0];
  if (first) {
    chips.push({
      key: `expiry-${first.item.id}`,
      label: `${first.item.name} expires ${expiresIn(first.days)}`,
      tone: 'expiry',
    });
  }
  const low = [...flags].sort((a, b) => a.pct_of_rda_7d - b.pct_of_rda_7d)[0];
  if (low) {
    chips.push({
      key: `low-${low.nutrient}`,
      label: `Low ${nutrientLabel(low.nutrient)}`,
      tone: 'nutrient',
    });
  }
  return chips;
}

/** "Magnesium has averaged 55% of its daily value this week." */
export function flagSentence(flag: MicronutrientFlag): string {
  const name = nutrientLabel(flag.nutrient);
  return `${name[0]!.toUpperCase()}${name.slice(1)} has averaged ${flag.pct_of_rda_7d}% of its daily value this week.`;
}

export type QuickRecipe = { recipe: Recipe; kcal: number; proteinG: number };

/**
 * Recipes the pantry covers in full, one serving of which fits the calories left. Highest
 * protein first, at most `limit`.
 */
export function quickRecipes(
  recipes: Recipe[],
  items: PantryItem[],
  kcalLeft: number,
  limit = 3,
): QuickRecipe[] {
  if (kcalLeft <= 0) return [];
  const stock = pantryStock(items);
  return recipes
    .filter((recipe) => matchRecipe(recipe, stock).makeable)
    .map((recipe) => ({
      recipe,
      kcal: recipe.per_serving.kcal ?? 0,
      proteinG: recipe.per_serving.protein_g ?? 0,
    }))
    .filter(({ kcal }) => kcal > 0 && kcal <= kcalLeft)
    .sort((a, b) => b.proteinG - a.proteinG || a.recipe.name.localeCompare(b.recipe.name))
    .slice(0, limit);
}

/** Share of a target eaten, 0 to 1 (more than 1 when over). Null without a target. */
export function eatenFraction(consumed: number, target: number): number | null {
  return target > 0 ? Math.max(0, consumed / target) : null;
}
