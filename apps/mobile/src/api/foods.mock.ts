import AsyncStorage from '@react-native-async-storage/async-storage';

import { localDateOf, nowUtcIso } from '@/lib/dates';
import { toEan13 } from '@/lib/barcode';
import { userFoodToFood, type NewUserFood } from '@/lib/foodEntry';
import { filterFoods } from '@/lib/foodSearch';
import { hydrateLogEntry } from '@/lib/nutrition';
import { planTake } from '@/lib/pantryDeduction';
import { foodsFixture } from '@/mocks/foods';
import type { FoodId, IsoDate } from '@/types/api';
import type { PantryItem } from '@/types/pantry';
import {
  LOG_SOURCES,
  MEAL_TYPES,
  type Food,
  type FoodLogEntry,
  type NewFoodLog,
  type StoredFoodLog,
} from '@/types/food';

import { FoodServiceError, type FoodService } from './foods.types';
import { pantry } from './pantry';

// Mock implementation of FoodService: sample foods from src/mocks/foods.ts, and a food
// log persisted ON THIS DEVICE ONLY in AsyncStorage. It survives closing and reopening
// the app, but it is not saved to the user's account and is not shared across devices.
// It is NOT production persistence.
//
// It behaves like the agreed food_logs design so the screens do not change when the real
// service replaces it: rows hold only the food id, grams and serving (no name, no nutrient
// copies), the name and nutrients are joined from the food on every read, and deletes are
// soft (`deleted_at`).

const MOCK_DELAY_MS = 300;
// v2: rows are now StoredFoodLog. Entries saved under v1 are not read or deleted.
export const FOOD_LOG_STORAGE_KEY = 'form.mock.food_log.v2';
/** Foods the person made (manual entry, label scan), on this device only. */
export const USER_FOODS_STORAGE_KEY = 'form.mock.user_foods.v1';

// The last list read from storage, so the synchronous findFood can see the person's foods.
// Every read of the log refreshes it first.
let userFoodsSnapshot: NewUserFood[] = [];

async function readUserFoods(): Promise<NewUserFood[]> {
  const raw = await AsyncStorage.getItem(USER_FOODS_STORAGE_KEY);
  let parsed: unknown = [];
  try {
    parsed = raw === null ? [] : JSON.parse(raw);
  } catch {
    parsed = [];
  }
  userFoodsSnapshot = Array.isArray(parsed)
    ? parsed.filter(
        (row): row is NewUserFood =>
          typeof row === 'object' && row !== null && typeof row.id === 'string',
      )
    : [];
  return userFoodsSnapshot;
}

/** The person's own food with this barcode, for the mock barcode lookup. */
export async function findMockUserFoodByBarcode(code: string): Promise<Food | null> {
  const target = toEan13(code);
  const match = (await readUserFoods()).find(
    (food) => food.barcode !== null && toEan13(food.barcode) === target,
  );
  return match ? userFoodToFood(match) : null;
}

// What each mock log took from the (in-memory) mock pantry, so a delete can give it back.
// Rows a log used up are kept whole, so a delete brings them back with their expiry date.
const taken = new Map<string, { food_id: FoodId; grams: number; removed: PantryItem[] }>();

/** Like the food_logs trigger: logging takes the food out of the pantry, up to what is there. */
async function takeFromPantry(log: NewFoodLog): Promise<void> {
  if (log.source === 'recipe' || taken.has(log.id)) return;
  const items = await pantry.list();
  const { changes, taken: grams } = planTake(items, log.food_id, log.grams);
  const removed = items.filter((item) =>
    changes.some((change) => 'remove' in change && change.id === item.id),
  );
  for (const change of changes) {
    await ('remove' in change
      ? pantry.remove(change.id)
      : pantry.update(change.id, { grams: change.grams, quantity: change.quantity }));
  }
  if (grams > 0) taken.set(log.id, { food_id: log.food_id, grams, removed });
}

/**
 * Undo a log's deduction, like return_to_pantry: rows it used up come back as they were, and
 * the rest goes onto the row that expires first, or a new row in grams.
 */
async function returnToPantry(logId: string): Promise<void> {
  const took = taken.get(logId);
  if (!took) return;
  taken.delete(logId);
  const restored = took.removed.reduce((sum, item) => sum + (item.grams ?? 0), 0);
  await giveBack(took.food_id, took.grams - restored);
  for (const { id: _id, user_id: _user, ...row } of took.removed) {
    await pantry.add(row);
  }
}

async function giveBack(foodId: FoodId, grams: number): Promise<void> {
  if (grams <= 0) return;
  const rows = (await pantry.list())
    .filter((item) => item.food_id === foodId && (item.grams ?? 0) > 0)
    .sort((a, b) =>
      (a.expiration_date ?? '9999-12-31').localeCompare(b.expiration_date ?? '9999-12-31'),
    );
  const row = rows[0];
  if (row) {
    const before = row.grams ?? 0;
    await pantry.update(row.id, {
      grams: Math.round((before + grams) * 10) / 10,
      quantity: Math.round(((row.quantity * (before + grams)) / before) * 100) / 100,
    });
    return;
  }
  await pantry.add({
    name: findFood(foodId)?.name ?? 'Food',
    quantity: grams,
    unit: 'g',
    expiration_date: null,
    category: null,
    grams,
    food_id: foodId,
  });
}

function delay(): Promise<void> {
  // No artificial latency under Jest.
  if (process.env.NODE_ENV === 'test') {
    return Promise.resolve();
  }
  return new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));
}

function isStoredFoodLog(value: unknown): value is StoredFoodLog {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const row = value as Partial<StoredFoodLog>;
  return (
    typeof row.id === 'string' &&
    typeof row.food_id === 'string' &&
    typeof row.logged_at === 'string' &&
    typeof row.grams === 'number' &&
    (MEAL_TYPES as readonly unknown[]).includes(row.meal) &&
    (LOG_SOURCES as readonly unknown[]).includes(row.source) &&
    (row.serving_label === null || typeof row.serving_label === 'string') &&
    (row.serving_quantity === null || typeof row.serving_quantity === 'number') &&
    (row.deleted_at === null || typeof row.deleted_at === 'string')
  );
}

const CORRUPT_LOG = 'Your saved food log could not be read.';

async function readAll(): Promise<StoredFoodLog[]> {
  const raw = await AsyncStorage.getItem(FOOD_LOG_STORAGE_KEY);
  if (raw === null) {
    return [];
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new FoodServiceError('corrupt_log', CORRUPT_LOG);
  }
  if (!Array.isArray(parsed) || !parsed.every(isStoredFoodLog)) {
    throw new FoodServiceError('corrupt_log', CORRUPT_LOG);
  }
  return parsed;
}

async function writeAll(rows: StoredFoodLog[]): Promise<void> {
  await AsyncStorage.setItem(FOOD_LOG_STORAGE_KEY, JSON.stringify(rows));
}

function findFood(id: FoodId): Food | undefined {
  const own = userFoodsSnapshot.find((food) => food.id === id);
  return own ? userFoodToFood(own) : foodsFixture.find((food) => food.id === id);
}

/** Join one row to its food. A row whose food is gone cannot be shown, so it is an error. */
function toEntry(row: StoredFoodLog): FoodLogEntry {
  const food = findFood(row.food_id);
  if (!food) {
    throw new FoodServiceError('corrupt_log', CORRUPT_LOG);
  }
  return hydrateLogEntry(row, food);
}

// Read-modify-write calls run one at a time so two quick taps cannot overwrite each other.
let writeQueue: Promise<unknown> = Promise.resolve();
function serialized<T>(task: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(task);
  writeQueue = run.catch(() => undefined);
  return run;
}

export const mockFoodService: FoodService = {
  async searchFoods(query: string): Promise<Food[]> {
    await delay();
    // The person's own foods first, like search_foods.
    const own = (await readUserFoods()).map(userFoodToFood);
    return [...filterFoods(own, query), ...filterFoods(foodsFixture, query)];
  },

  async getFood(id: FoodId): Promise<Food | null> {
    await delay();
    await readUserFoods();
    return findFood(id) ?? null;
  },

  async listLogEntries(date: IsoDate): Promise<FoodLogEntry[]> {
    await delay();
    await readUserFoods();
    const rows = await readAll();
    return rows
      .filter((row) => row.deleted_at === null && localDateOf(row.logged_at) === date)
      .sort((a, b) => a.logged_at.localeCompare(b.logged_at))
      .map(toEntry);
  },

  async addLogEntry(log: NewFoodLog): Promise<FoodLogEntry> {
    await delay();
    await readUserFoods();
    if (!findFood(log.food_id)) {
      throw new FoodServiceError('unknown_food', 'That food could not be found.');
    }
    return serialized(async () => {
      const rows = await readAll();
      const without = rows.filter((existing) => existing.id !== log.id);
      const row: StoredFoodLog = { ...log, deleted_at: null };
      await writeAll([...without, row]);
      await takeFromPantry(log);
      return toEntry(row);
    });
  },

  async addLogEntries(logs: NewFoodLog[]): Promise<FoodLogEntry[]> {
    await readUserFoods();
    // All or none: check every food before writing any row.
    if (logs.some((log) => !findFood(log.food_id))) {
      throw new FoodServiceError('unknown_food', 'That food could not be found.');
    }
    const saved: FoodLogEntry[] = [];
    for (const log of logs) {
      saved.push(await mockFoodService.addLogEntry(log));
    }
    return saved;
  },

  async createFood(food: NewUserFood): Promise<Food> {
    await delay();
    return serialized(async () => {
      const foods = await readUserFoods();
      if (
        food.barcode !== null &&
        foods.some((other) => other.id !== food.id && other.barcode === food.barcode)
      ) {
        throw new FoodServiceError(
          'duplicate_barcode',
          'You already made a food with this barcode.',
        );
      }
      const next = [...foods.filter((other) => other.id !== food.id), food];
      await AsyncStorage.setItem(USER_FOODS_STORAGE_KEY, JSON.stringify(next));
      userFoodsSnapshot = next;
      return userFoodToFood(food);
    });
  },

  async removeLogEntry(entryId: string): Promise<void> {
    await delay();
    return serialized(async () => {
      const rows = await readAll();
      const deletedAt = nowUtcIso();
      await writeAll(
        rows.map((row) =>
          row.id === entryId && row.deleted_at === null ? { ...row, deleted_at: deletedAt } : row,
        ),
      );
      await returnToPantry(entryId);
    });
  },

  async activeDays(fromDate: IsoDate, toDate: IsoDate): Promise<IsoDate[]> {
    await delay();
    const rows = await readAll();
    const days = new Set<IsoDate>();
    for (const row of rows) {
      const day = localDateOf(row.logged_at);
      if (row.deleted_at === null && day >= fromDate && day <= toDate) {
        days.add(day);
      }
    }
    return [...days].sort();
  },
};
