import type { PantryItemInput } from '@/types/pantry';

/** One thing to buy. Grams, like everything else; null for a free-text item ("paper towels"). */
export interface ShoppingItem {
  id: string;
  name: string;
  food_id: string | null;
  grams: number | null;
  /** The recipe it was added for, shown under the name. */
  recipe_name: string | null;
  checked: boolean;
  added_at: string;
}

export interface NewShoppingItem {
  name: string;
  food_id?: string | null;
  grams?: number | null;
  recipe_name?: string | null;
}

let counter = 0;
function newId(now: string): string {
  counter += 1;
  return `${now}-${counter}`;
}

/** True when this food is already on the list and not yet bought. */
export function isOnList(list: ShoppingItem[], foodId: string): boolean {
  return list.some((item) => item.food_id === foodId && !item.checked);
}

/**
 * Add an item. The same food twice keeps one row and takes the larger amount, since two
 * recipes needing 200 g and 300 g of rice usually means "buy a bag", not 500 g exactly.
 * A free-text name that is already there unchecked is not added again.
 */
export function addItem(list: ShoppingItem[], input: NewShoppingItem, now: string): ShoppingItem[] {
  const name = input.name.trim();
  if (!name) return list;
  const grams = input.grams == null ? null : Math.max(0, Math.round(input.grams));
  const same = list.find((item) =>
    input.food_id
      ? item.food_id === input.food_id && !item.checked
      : !item.food_id && !item.checked && item.name.toLowerCase() === name.toLowerCase(),
  );
  if (same) {
    if (grams === null || (same.grams !== null && same.grams >= grams)) return list;
    return list.map((item) => (item === same ? { ...item, grams } : item));
  }
  return [
    ...list,
    {
      id: newId(now),
      name,
      food_id: input.food_id ?? null,
      grams,
      recipe_name: input.recipe_name ?? null,
      checked: false,
      added_at: now,
    },
  ];
}

/** The recipe screen's toggle: on the list → off, off → on. */
export function toggleFood(list: ShoppingItem[], input: NewShoppingItem & { food_id: string }, now: string) {
  return isOnList(list, input.food_id)
    ? list.filter((item) => !(item.food_id === input.food_id && !item.checked))
    : addItem(list, input, now);
}

export function setChecked(list: ShoppingItem[], id: string, checked: boolean): ShoppingItem[] {
  return list.map((item) => (item.id === id ? { ...item, checked } : item));
}

export function removeItem(list: ShoppingItem[], id: string): ShoppingItem[] {
  return list.filter((item) => item.id !== id);
}

export function clearChecked(list: ShoppingItem[]): ShoppingItem[] {
  return list.filter((item) => !item.checked);
}

/** Unbought first, in the order added; bought ones sink to the bottom. */
export function sortForDisplay(list: ShoppingItem[]): ShoppingItem[] {
  return [...list.filter((item) => !item.checked), ...list.filter((item) => item.checked)];
}

/** What a bought item becomes in the pantry. Free-text items have no food, so they count as 1. */
export function toPantryInput(item: ShoppingItem): PantryItemInput {
  return item.grams !== null
    ? {
        name: item.name,
        quantity: item.grams,
        unit: 'g',
        grams: item.grams,
        food_id: item.food_id,
        expiration_date: null,
        category: null,
      }
    : {
        name: item.name,
        quantity: 1,
        unit: 'pcs',
        grams: null,
        food_id: item.food_id,
        expiration_date: null,
        category: null,
      };
}
