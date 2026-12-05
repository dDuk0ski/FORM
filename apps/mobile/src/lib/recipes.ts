import { RecipeServiceError } from '@/api/recipes';
import type { FoodId, IsoDate } from '@/types/api';
import type { PantryItem } from '@/types/pantry';
import type { Recipe, RecipeIngredient } from '@/types/recipe';

import { daysBetween } from './dates';

/** A pantry item counts as "use soon" when it expires within this many days (today included). */
export const USE_SOON_DAYS = 3;

/** Grams in stock per food. Only items tied to a food count; grams falls back to a gram quantity. */
export function pantryStock(items: PantryItem[]): Map<FoodId, number> {
  const stock = new Map<FoodId, number>();
  for (const item of items) {
    if (!item.food_id) continue;
    const grams = item.grams ?? (item.unit === 'g' ? item.quantity : 0);
    if (grams > 0) {
      stock.set(item.food_id, (stock.get(item.food_id) ?? 0) + grams);
    }
  }
  return stock;
}

export interface IngredientStatus {
  ingredient: RecipeIngredient;
  /** Grams needed for the servings asked for. */
  needed: number;
  have: number;
  enough: boolean;
}

export interface RecipeMatch {
  ingredients: IngredientStatus[];
  haveCount: number;
  total: number;
  /** Every ingredient is in the pantry in full: what cook_recipe needs to succeed. */
  makeable: boolean;
}

/** Same rule as makeable_recipes and cook_recipe: grams scale with servings, staples are ignored. */
export function matchRecipe(
  recipe: Recipe,
  stock: Map<FoodId, number>,
  servings: number = recipe.servings,
): RecipeMatch {
  const ingredients = recipe.ingredients.map((ingredient) => {
    const needed = (ingredient.grams * servings) / recipe.servings;
    const have = stock.get(ingredient.food_id) ?? 0;
    return { ingredient, needed, have, enough: have >= needed };
  });
  const haveCount = ingredients.filter((status) => status.enough).length;
  return {
    ingredients,
    haveCount,
    total: ingredients.length,
    makeable: ingredients.length > 0 && haveCount === ingredients.length,
  };
}

/** The pantry item in this recipe that expires first, if that is within USE_SOON_DAYS. */
export function useSoonItem(
  recipe: Recipe,
  items: PantryItem[],
  today: IsoDate,
): PantryItem | null {
  const foods = new Set(recipe.ingredients.map((ingredient) => ingredient.food_id));
  let soonest: PantryItem | null = null;
  for (const item of items) {
    if (!item.food_id || !foods.has(item.food_id) || !item.expiration_date) continue;
    const days = daysBetween(today, item.expiration_date);
    if (days < 0 || days >= USE_SOON_DAYS) continue;
    if (!soonest || item.expiration_date < soonest.expiration_date!) {
      soonest = item;
    }
  }
  return soonest;
}

export interface PantryPick {
  food_id: FoodId;
  label: string;
}

/** Pantry foods that at least one recipe uses, labelled with the pantry name. */
export function pantryPicks(items: PantryItem[], recipes: Recipe[]): PantryPick[] {
  const used = new Set(recipes.flatMap((recipe) => recipe.ingredients.map((i) => i.food_id)));
  const picks = new Map<FoodId, PantryPick>();
  for (const item of items) {
    if (item.food_id && used.has(item.food_id) && !picks.has(item.food_id)) {
      picks.set(item.food_id, { food_id: item.food_id, label: item.name });
    }
  }
  return [...picks.values()];
}

export type RecipeFilter = 'cook_now' | 'all';

export interface RecipeCard {
  recipe: Recipe;
  match: RecipeMatch;
  useSoon: PantryItem | null;
}

/**
 * Recipes for the Cook tab. Picked foods must all be in the recipe. Ranked: makeable first,
 * then ones using something about to expire, then by share of ingredients on hand.
 */
export function rankRecipes(
  recipes: Recipe[],
  items: PantryItem[],
  options: { filter: RecipeFilter; picked: FoodId[]; query: string; today: IsoDate },
): RecipeCard[] {
  const stock = pantryStock(items);
  const query = options.query.trim().toLowerCase();
  return recipes
    .filter((recipe) => !query || recipe.name.toLowerCase().includes(query))
    .filter((recipe) =>
      options.picked.every((food) => recipe.ingredients.some((i) => i.food_id === food)),
    )
    .map((recipe) => ({
      recipe,
      match: matchRecipe(recipe, stock),
      useSoon: useSoonItem(recipe, items, options.today),
    }))
    .filter((card) => options.filter === 'all' || card.match.makeable)
    .sort(
      (a, b) =>
        Number(b.match.makeable) - Number(a.match.makeable) ||
        Number(b.useSoon !== null) - Number(a.useSoon !== null) ||
        b.match.haveCount / b.match.total - a.match.haveCount / a.match.total ||
        a.recipe.name.localeCompare(b.recipe.name),
    );
}

// Display names for the seeded USDA ingredients whose full names read badly in a list.
const DISPLAY_NAMES: Record<string, string> = {
  'Beans, kidney, red, mature seeds, canned, drained solids': 'Kidney beans, canned',
  'Beans, pinto, mature seeds, canned, drained solids, rinsed in tap water': 'Pinto beans, canned',
  'Beans, snap, green, raw': 'Green beans',
  'Beef, ground, 90% lean meat / 10% fat, raw': 'Ground beef, 90% lean',
  'Bread, pita, whole-wheat': 'Whole-wheat pita',
  'Cheese, monterey': 'Monterey Jack cheese',
  'Cheese, parmesan, grated': 'Parmesan, grated',
  'Cheese, ricotta, part skim milk': 'Ricotta, part skim',
  'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw': 'Chicken breast',
  'Corn, sweet, yellow, frozen, kernels cut off cob, unprepared': 'Frozen corn',
  'Cream, sour, reduced fat, cultured': 'Sour cream, reduced fat',
  'Crustaceans, shrimp, raw': 'Shrimp',
  'Fish, cod, Atlantic, raw': 'Cod',
  'Fish, salmon, Atlantic, farmed, raw': 'Salmon',
  'Fish, tilapia, raw': 'Tilapia',
  'Grapes, red or green': 'Grapes',
  'Milk, nonfat, fluid, with added vitamin A and vitamin D': 'Skim milk',
  'Noodles, egg, enriched, cooked': 'Egg noodles, cooked',
  'Onions, spring or scallions': 'Green onions',
  'Peas, green, frozen, unprepared': 'Frozen peas',
  'Peppers, chili, green, canned': 'Green chiles, canned',
  'Peppers, jalapeno, raw': 'Jalapeño',
  'Peppers, sweet, green, raw': 'Green bell pepper',
  'Peppers, sweet, red, raw': 'Red bell pepper',
  'Pineapple, raw, all varieties': 'Pineapple',
  'Potatoes, flesh and skin, raw': 'Potatoes',
  'Potatoes, russet, flesh and skin, raw': 'Russet potatoes',
  'Raisins, dark, seedless': 'Raisins',
  'Rice, brown, long-grain, raw': 'Brown rice, uncooked',
  'Rice, white, long-grain, regular, raw, enriched': 'White rice, uncooked',
  'Rolls, hamburger or hotdog, plain': 'Burger buns',
  'Sauce, pasta, spaghetti/marinara, ready-to-serve': 'Marinara sauce',
  'Squash, summer, crookneck and straightneck, raw': 'Yellow squash',
  'Squash, summer, zucchini, includes skin, raw': 'Zucchini',
  'Tomato juice, canned, without salt added': 'Tomato juice',
  'Tomato products, canned, paste, without salt added': 'Tomato paste',
  'Tomato products, canned, sauce': 'Tomato sauce',
  'Tomatoes, red, ripe, canned, packed in tomato juice': 'Canned tomatoes',
  'Tomatoes, red, ripe, canned, stewed': 'Stewed tomatoes',
  'Tortillas, ready-to-bake or -fry, corn': 'Corn tortillas',
  'Turkey, Ground, raw': 'Ground turkey',
  'Turkey, whole, meat only, cooked, roasted': 'Roast turkey',
  'Vegetables, mixed, frozen, unprepared': 'Frozen mixed vegetables',
};

/** A short name for an ingredient: "Chicken, broiler or fryers, breast, ..." -> "Chicken breast". */
export function shortFoodName(name: string): string {
  const base = name.replace(/\s*\([^)]*\)/g, '').trim();
  const mapped = DISPLAY_NAMES[base];
  if (mapped) return mapped;
  // Otherwise drop trailing preparation words ("Onion, raw" -> "Onion").
  const parts = base.split(', ').filter((part) => !['raw', 'cooked', 'dry'].includes(part));
  return parts.slice(0, 2).join(', ') || base;
}

export function servingsLabel(count: number): string {
  return count === 1 ? '1 serving' : `${count} servings`;
}

/** What the app says after a cook is logged. */
export function cookedMessage(name: string, made: number, eaten: number): string {
  const left = made - eaten;
  const ate = eaten > 0 ? `Logged ${servingsLabel(eaten)} of ${name}.` : `${name} is cooked.`;
  return left > 0 ? `${ate} ${servingsLabel(left)} saved to your pantry as leftovers.` : ate;
}

export function cookErrorMessage(error: Error): string {
  if (error instanceof RecipeServiceError) {
    if (error.message.startsWith('Insufficient pantry stock')) {
      return 'Your pantry is short on an ingredient. Update your pantry and try again.';
    }
    if (error.code === 'not_ready') {
      return error.message;
    }
  }
  return 'Could not log that recipe. Try again.';
}
