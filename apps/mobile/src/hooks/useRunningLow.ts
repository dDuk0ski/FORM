import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { Alert } from 'react-native';

import { pantry } from '@/api/pantry';
import { todayLocal } from '@/lib/dates';
import {
  EMPTY_RUNNING_LOW,
  findRunningLow,
  nextRunningLowState,
  notYetPrompted,
  runningLowMessage,
  updatePeaks,
  type LowItem,
  type RunningLowState,
} from '@/lib/runningLow';
import { isOnList, type ShoppingItem } from '@/lib/shoppingList';
import type { PantryItem } from '@/types/pantry';

import { SHOPPING_LIST_KEY, useUpdateShoppingList } from './useShoppingList';

// The "You're almost out of oats" prompt after a deduction (lib/runningLow). Peaks and the
// once-a-day stamps live on the device next to the shopping list.
const STORAGE_KEY = 'form.running-low.v1';
const PANTRY_KEY = ['pantry'] as const;

async function readState(): Promise<RunningLowState> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<RunningLowState>) : null;
    return { peaks: parsed?.peaks ?? {}, prompted: parsed?.prompted ?? {} };
  } catch {
    return EMPTY_RUNNING_LOW;
  }
}

/** Forget it on this device along with the shopping list (sign-out). */
export async function clearRunningLow(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}

/**
 * Compares the pantry from before a deduction with a fresh read, records what was asked about
 * and returns the foods worth a prompt. Never throws: a failed read just means no prompt.
 */
async function findLow(queryClient: QueryClient, before: PantryItem[]): Promise<LowItem[]> {
  try {
    const after = await queryClient.fetchQuery({
      queryKey: PANTRY_KEY,
      queryFn: () => pantry.list(),
      staleTime: 0,
    });
    const list = queryClient.getQueryData<ShoppingItem[]>(SHOPPING_LIST_KEY) ?? [];
    const today = todayLocal();
    const state = await readState();
    const low = notYetPrompted(
      findRunningLow(before, after, updatePeaks(state.peaks, before)),
      state.prompted,
      today,
      (food) => isOnList(list, food),
    );
    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(nextRunningLowState(state, before, after, low, today)),
    );
    return low;
  } catch {
    return [];
  }
}

// Logging several foods in a row (the gap closer) must still ask once: findings that arrive
// while a prompt is pending or open wait and join the next one.
let pending: LowItem[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let open = false;
const GATHER_MS = 800;

function queuePrompt(low: LowItem[], show: (low: LowItem[], done: () => void) => void) {
  pending = [...pending, ...low.filter((l) => !pending.some((p) => p.food_id === l.food_id))];
  if (open || timer) return;
  timer = setTimeout(function flush() {
    timer = null;
    if (pending.length === 0) return;
    const batch = pending;
    pending = [];
    open = true;
    show(batch, () => {
      open = false;
      if (pending.length > 0) timer = setTimeout(flush, GATHER_MS);
    });
  }, GATHER_MS);
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * For code that takes food out of the pantry. Call `snapshot()` before the write and
 * `check(before)` after it succeeds. With an `intro` (cooking's "Enjoy!"), the running-low
 * question joins that alert instead of showing one of its own.
 */
export function useRunningLow() {
  const queryClient = useQueryClient();
  const { mutate: updateList } = useUpdateShoppingList();

  const snapshot = useCallback(
    () => queryClient.getQueryData<PantryItem[]>(PANTRY_KEY),
    [queryClient],
  );

  const addToList = useCallback(
    (low: LowItem[]) =>
      updateList({
        type: 'addMany',
        items: low.map((item) => ({
          name: capitalize(item.name),
          food_id: item.food_id,
          grams: item.restock,
        })),
      }),
    [updateList],
  );

  const ask = useCallback(
    (low: LowItem[], intro?: { title: string; message: string }, done?: () => void) => {
      const question = runningLowMessage(low);
      Alert.alert(
        intro?.title ?? 'Running low',
        intro ? `${intro.message}\n\n${question}` : question,
        [
          { text: 'Not now', style: 'cancel', onPress: done },
          {
            text: 'Add to list',
            onPress: () => {
              addToList(low);
              done?.();
            },
          },
        ],
        { onDismiss: done },
      );
    },
    [addToList],
  );

  const check = useCallback(
    async (before: PantryItem[] | undefined, intro?: { title: string; message: string }) => {
      const low = before ? await findLow(queryClient, before) : [];
      if (intro) {
        if (low.length > 0) ask(low, intro);
        else Alert.alert(intro.title, intro.message);
        return;
      }
      if (low.length > 0) queuePrompt(low, (batch, done) => ask(batch, undefined, done));
    },
    [queryClient, ask],
  );

  return useMemo(() => ({ snapshot, check }), [snapshot, check]);
}
