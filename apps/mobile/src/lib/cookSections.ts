import type { IsoDate } from '@/types/api';
import type { PantryItem } from '@/types/pantry';
import type { Recipe } from '@/types/recipe';

import { daysBetween, parseLocalDate } from './dates';
import {
  matchRecipe,
  pantryStock,
  shortFoodName,
  useSoonItem,
  type IngredientStatus,
  type RecipeMatch,
} from './recipes';

// The Cook tab, grouped by how close the user is to cooking. Every recipe lands in exactly one
// section, the first that fits:
//   ready      every ingredient is in the pantry in full (what log_cooked_recipe needs)
//   one_away   exactly one ingredient is short, so one shopping-list item away
//   use_it_up  uses a pantry item that expires within USE_SOON_DAYS
//   rest       everything else, closest first
// A ready or one-away recipe that also uses something expiring keeps its section and sorts first
// in it; the card still names the item.

export type CookSectionKey = 'ready' | 'one_away' | 'use_it_up' | 'rest';

export interface CookCard {
  recipe: Recipe;
  match: RecipeMatch;
  /** The recipe's pantry item that expires first, when that is within USE_SOON_DAYS. */
  useSoon: PantryItem | null;
  /** Ingredients short in the pantry, in recipe order. */
  missing: IngredientStatus[];
}

export interface CookSection {
  key: CookSectionKey;
  title: string;
  /** One line under the title saying what the section means. */
  hint: string;
  cards: CookCard[];
}

const SECTION_TEXT: Record<CookSectionKey, { title: string; hint: string }> = {
  ready: { title: 'Ready now', hint: 'You have everything for these.' },
  one_away: { title: 'One away', hint: 'Missing a single ingredient.' },
  use_it_up: { title: 'Use it up', hint: 'Recipes for food that expires soon.' },
  rest: { title: 'Everything else', hint: 'Closest to cookable first.' },
};

const ORDER: CookSectionKey[] = ['ready', 'one_away', 'use_it_up', 'rest'];

export function sectionOf(card: CookCard): CookSectionKey {
  if (card.match.makeable) return 'ready';
  if (card.missing.length === 1) return 'one_away';
  if (card.useSoon) return 'use_it_up';
  return 'rest';
}

/** Recipe name or any ingredient name contains the query, ignoring case. */
export function matchesQuery(recipe: Recipe, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (recipe.name.toLowerCase().includes(q)) return true;
  return recipe.ingredients.some(
    (ingredient) =>
      shortFoodName(ingredient.food_name).toLowerCase().includes(q) ||
      ingredient.food_name.toLowerCase().includes(q),
  );
}

function share(card: CookCard): number {
  return card.match.total > 0 ? card.match.haveCount / card.match.total : 0;
}

/** Soonest expiry first; recipes without one after. */
function bySoonest(a: CookCard, b: CookCard): number {
  const ae = a.useSoon?.expiration_date ?? '9999-12-31';
  const be = b.useSoon?.expiration_date ?? '9999-12-31';
  return ae.localeCompare(be);
}

const byName = (a: CookCard, b: CookCard) => a.recipe.name.localeCompare(b.recipe.name);

const SORTS: Record<CookSectionKey, (a: CookCard, b: CookCard) => number> = {
  ready: (a, b) => bySoonest(a, b) || byName(a, b),
  one_away: (a, b) => bySoonest(a, b) || byName(a, b),
  use_it_up: (a, b) => bySoonest(a, b) || share(b) - share(a) || byName(a, b),
  rest: (a, b) => share(b) - share(a) || byName(a, b),
};

/** Builds one card per recipe against the pantry. */
export function cookCards(recipes: Recipe[], items: PantryItem[], today: IsoDate): CookCard[] {
  const stock = pantryStock(items);
  return recipes.map((recipe) => {
    const match = matchRecipe(recipe, stock);
    return {
      recipe,
      match,
      useSoon: useSoonItem(recipe, items, today),
      missing: match.ingredients.filter((status) => !status.enough),
    };
  });
}

/**
 * The Cook tab's sections, in order, empty ones left out. Search narrows every section the same
 * way, so a query still finds a recipe wherever it sits.
 */
export function cookSections(
  recipes: Recipe[],
  items: PantryItem[],
  options: { query: string; today: IsoDate },
): CookSection[] {
  const cards = cookCards(
    recipes.filter((recipe) => matchesQuery(recipe, options.query)),
    items,
    options.today,
  );
  const grouped = new Map<CookSectionKey, CookCard[]>(ORDER.map((key) => [key, []]));
  for (const card of cards) grouped.get(sectionOf(card))!.push(card);
  return ORDER.filter((key) => grouped.get(key)!.length > 0).map((key) => ({
    key,
    ...SECTION_TEXT[key],
    cards: [...grouped.get(key)!].sort(SORTS[key]),
  }));
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Uses your spinach today", "... by tomorrow", "... before Thu". */
export function expiringLabel(item: PantryItem, today: IsoDate): string {
  const name = shortFoodName(item.name).toLowerCase();
  const date = item.expiration_date;
  const days = date ? daysBetween(today, date) : null;
  if (days === null || days < 0) return `Uses your ${name}`;
  if (days === 0) return `Uses your ${name} today`;
  if (days === 1) return `Uses your ${name} by tomorrow`;
  return `Uses your ${name} before ${WEEKDAYS[parseLocalDate(date!).getDay()]}`;
}

/** The count beside the ingredient meter, so the meter's colors never carry meaning alone. */
export function haveLabel(match: RecipeMatch): string {
  if (match.total === 0) return 'No ingredients listed';
  if (match.makeable) return `All ${match.total} ingredients`;
  return `${match.haveCount} of ${match.total} ingredients`;
}

/** The line under the Cook title: "2 ready now · 3 one away", or the plain question. */
export function cookSummary(sections: CookSection[]): string {
  const count = (key: CookSectionKey) => sections.find((s) => s.key === key)?.cards.length ?? 0;
  const parts = [
    count('ready') > 0 ? `${count('ready')} ready now` : null,
    count('one_away') > 0 ? `${count('one_away')} one away` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : 'What can you make with what you have?';
}
