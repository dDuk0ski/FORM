import AsyncStorage from '@react-native-async-storage/async-storage';

import { cookPantryFixture } from '@/mocks/cookPantry';
import type { PantryItemId } from '@/types/api';
import type { CookPantryItem } from '@/types/cook';

import type { CookService } from './cook.types';

// Mock version of CookService: the sample pantry (mocks/cookPantry.ts) and the hive, both saved
// ON THIS PHONE in AsyncStorage. They survive closing the app, but aren't in anyone's account.
//
// The pantry is saved too (not just read from the sample file) so that "Complete" on a recipe
// can subtract from it later and the change sticks.

export const COOK_PANTRY_KEY = 'form.mock.cook_pantry.v1';
export const COOK_HIVE_KEY = 'form.cook.hive.v1';

const MOCK_DELAY_MS = 300;

/** A short pause, so loading states show like they would with a real database. */
function delay(): Promise<void> {
  if (process.env.NODE_ENV === 'test') return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));
}

/** Read a saved JSON list, or null if there isn't one (or it can't be read). */
async function readList<T>(key: string): Promise<T[] | null> {
  const raw = await AsyncStorage.getItem(key);
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch {
    return null;
  }
}

export const mockCookService: CookService = {
  async listPantry() {
    await delay();
    // First run: start from the sample pantry and save it.
    const saved = await readList<CookPantryItem>(COOK_PANTRY_KEY);
    if (saved) return saved;
    const fresh = cookPantryFixture();
    await AsyncStorage.setItem(COOK_PANTRY_KEY, JSON.stringify(fresh));
    return fresh;
  },

  async getHive() {
    const saved = await readList<unknown>(COOK_HIVE_KEY);
    // Anything that isn't an id is dropped, so a bad saved value can't break the screen.
    return (saved ?? []).filter((id): id is PantryItemId => typeof id === 'string');
  },

  async setHive(ids) {
    const unique = [...new Set(ids)];
    await AsyncStorage.setItem(COOK_HIVE_KEY, JSON.stringify(unique));
    return unique;
  },
};
