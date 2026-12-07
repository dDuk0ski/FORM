import type { IsoDate } from '@/types/api';
import type { PantryItem } from '@/types/pantry';

import { shortFoodName } from './recipes';

// "You're almost out of oats." After cooking or logging a food takes stock out of the pantry, a
// food counts as running low when what is left is under RUNNING_LOW_FRACTION of its starting
// amount, or less than the serving just used (so the next one will not fit). Pantry rows do not
// record how much they started with, so the starting amount is the most this device has seen of
// that food in stock (`peaks`), which is the package size for anything added after this shipped.
// Leftovers are not groceries and are skipped. Each food is asked about at most once a day.

export const RUNNING_LOW_FRACTION = 0.15;

export interface LowItem {
  food_id: string;
  /** Short, lower-case, ready for a sentence: "oats". */
  name: string;
  /** Grams still in the pantry; 0 when the last of it was used. */
  left: number;
  /** What to put on the shopping list: the starting amount, rounded. */
  restock: number;
}

/** Device-side memory: the most of each food seen in stock, and the day each was last asked. */
export interface RunningLowState {
  peaks: Record<string, number>;
  prompted: Record<string, IsoDate>;
}

export const EMPTY_RUNNING_LOW: RunningLowState = { peaks: {}, prompted: {} };

interface Stock {
  grams: number;
  name: string;
}

/** Grams per food across its pantry rows, leftovers and rows without grams left out. */
export function stockByFood(items: PantryItem[]): Map<string, Stock> {
  const stock = new Map<string, Stock>();
  for (const item of items) {
    if (!item.food_id || item.recipe_log_id) continue;
    const grams = item.grams ?? 0;
    if (grams <= 0) continue;
    const current = stock.get(item.food_id);
    stock.set(item.food_id, {
      grams: (current?.grams ?? 0) + grams,
      name: current?.name ?? item.name,
    });
  }
  return stock;
}

/** Raises each food's peak to what is in stock now. */
export function updatePeaks(
  peaks: Record<string, number>,
  items: PantryItem[],
): Record<string, number> {
  const next = { ...peaks };
  for (const [food, { grams }] of stockByFood(items)) {
    next[food] = Math.max(next[food] ?? 0, grams);
  }
  return next;
}

/**
 * Foods that a deduction (`before` → `after`) left running low. Only foods whose stock went
 * down count, so a pantry refresh that changes nothing never prompts.
 */
export function findRunningLow(
  before: PantryItem[],
  after: PantryItem[],
  peaks: Record<string, number>,
): LowItem[] {
  const was = stockByFood(before);
  const now = stockByFood(after);
  const low: LowItem[] = [];
  for (const [food, { grams: had, name }] of was) {
    const left = now.get(food)?.grams ?? 0;
    const used = had - left;
    if (used <= 0.05) continue;
    const start = Math.max(peaks[food] ?? 0, had);
    if (left < start * RUNNING_LOW_FRACTION || left < used) {
      low.push({
        food_id: food,
        name: shortFoodName(name).toLowerCase(),
        left: Math.max(0, Math.round(left)),
        restock: Math.round(start),
      });
    }
  }
  return low;
}

/** Drops foods already asked about today or already on the shopping list. */
export function notYetPrompted(
  low: LowItem[],
  prompted: Record<string, IsoDate>,
  today: IsoDate,
  onList: (foodId: string) => boolean,
): LowItem[] {
  return low.filter((item) => prompted[item.food_id] !== today && !onList(item.food_id));
}

/**
 * The state after a deduction: peaks raised from `before`, a food that ran out forgets its peak
 * (the next package starts fresh), the foods just asked about stamped with today, and stamps
 * from earlier days cleared.
 */
export function nextRunningLowState(
  state: RunningLowState,
  before: PantryItem[],
  after: PantryItem[],
  asked: LowItem[],
  today: IsoDate,
): RunningLowState {
  const peaks = updatePeaks(state.peaks, before);
  const remaining = stockByFood(after);
  for (const food of stockByFood(before).keys()) {
    if (!remaining.has(food)) delete peaks[food];
  }
  const prompted: Record<string, IsoDate> = {};
  for (const [food, day] of Object.entries(state.prompted)) {
    if (day === today) prompted[food] = day;
  }
  for (const item of asked) prompted[item.food_id] = today;
  return { peaks, prompted };
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** "You're almost out of oats. Add to shopping list?" One sentence for any number of foods. */
export function runningLowMessage(low: LowItem[]): string {
  const out = low.filter((item) => item.left === 0).map((item) => item.name);
  const almost = low.filter((item) => item.left > 0).map((item) => item.name);
  const parts: string[] = [];
  if (almost.length > 0) parts.push(`You're almost out of ${joinNames(almost)}.`);
  if (out.length > 0) parts.push(`You've used the last of your ${joinNames(out)}.`);
  const question = low.length === 1 ? 'Add to shopping list?' : 'Add them to your shopping list?';
  return `${parts.join(' ')} ${question}`;
}
