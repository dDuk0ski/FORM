import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { nowUtcIso } from '@/lib/dates';
import {
  addItem,
  clearChecked,
  removeItem,
  setChecked,
  toggleFood,
  type NewShoppingItem,
  type ShoppingItem,
} from '@/lib/shoppingList';

// The shopping list lives on the device for now. There is no table for it in the schema; a
// `shopping_list_items` table (user-scoped, RLS) is what it needs to sync across phones.
const STORAGE_KEY = 'form.shopping-list.v1';
export const SHOPPING_LIST_KEY = ['shopping-list'] as const;

async function read(): Promise<ShoppingItem[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as ShoppingItem[]) : [];
  } catch {
    return [];
  }
}

/** Forget the list on this device: a new account must not inherit someone's groceries. */
export async function clearShoppingList(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}

export function useShoppingList() {
  return useQuery({ queryKey: SHOPPING_LIST_KEY, queryFn: read });
}

export type ShoppingAction =
  | { type: 'add'; item: NewShoppingItem }
  | { type: 'addMany'; items: NewShoppingItem[] }
  | { type: 'toggleFood'; item: NewShoppingItem & { food_id: string } }
  | { type: 'check'; id: string; checked: boolean }
  | { type: 'remove'; id: string }
  | { type: 'clearChecked' }
  | { type: 'removeMany'; ids: string[] };

function apply(list: ShoppingItem[], action: ShoppingAction): ShoppingItem[] {
  const now = nowUtcIso();
  switch (action.type) {
    case 'add':
      return addItem(list, action.item, now);
    case 'addMany':
      return action.items.reduce((acc, item) => addItem(acc, item, now), list);
    case 'toggleFood':
      return toggleFood(list, action.item, now);
    case 'check':
      return setChecked(list, action.id, action.checked);
    case 'remove':
      return removeItem(list, action.id);
    case 'clearChecked':
      return clearChecked(list);
    case 'removeMany':
      return list.filter((item) => !action.ids.includes(item.id));
  }
}

/**
 * Every change goes through here. The change is applied to the cached list first, so icons
 * flip under the finger, and then that same list is saved: one source of truth, and fast taps
 * in a row each build on the last.
 */
export function useUpdateShoppingList() {
  const queryClient = useQueryClient();
  return useMutation({
    // one at a time, so each change starts from the one before it
    scope: { id: 'shopping-list' },
    onMutate: async (action: ShoppingAction) => {
      const current =
        queryClient.getQueryData<ShoppingItem[]>(SHOPPING_LIST_KEY) ??
        (await queryClient.ensureQueryData({ queryKey: SHOPPING_LIST_KEY, queryFn: read })) ??
        [];
      queryClient.setQueryData(SHOPPING_LIST_KEY, apply(current, action));
    },
    mutationFn: async (_action: ShoppingAction) => {
      const next = queryClient.getQueryData<ShoppingItem[]>(SHOPPING_LIST_KEY) ?? [];
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    },
  });
}
