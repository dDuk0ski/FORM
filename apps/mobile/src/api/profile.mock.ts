import AsyncStorage from '@react-native-async-storage/async-storage';

import { DEFAULT_UNITS } from '@/types/bodyMetrics';
import type { Goal } from '@/types/setup';

import { UNITS_STORAGE_KEY } from './bodyMetrics.mock';
import {
  ProfileError,
  assertValidUpdate,
  isGoal,
  isUnits,
  type Profile,
  type ProfileService,
  type ProfileUpdate,
} from './profile.types';
import { mockSetup } from './setup.mock';

// Mock ProfileService: saved ON THIS DEVICE ONLY in AsyncStorage, never sent anywhere.
// Not production persistence.
//
// Units live under the same key the mock weigh-in service reads (UNITS_STORAGE_KEY), so
// there is one stored value: changing units here is what useUnits() sees on Weigh in and
// Progress. The goal has its own key. When nothing is stored yet, the goal falls back to
// what Mason's mock setup collected this session (in memory), then to 'maintain'.
// Height is read from that same setup session only; it is null when unknown.

export const PROFILE_GOAL_STORAGE_KEY = 'form.mock.profile_goal.v1';
export const DEFAULT_GOAL: Goal = 'maintain';

const CM_PER_INCH = 2.54;

async function setupFallback(): Promise<{ goal: Goal | null; heightCm: number | null }> {
  const setup = await mockSetup.get();
  const stats = setup.bodyStats;
  if (!stats) {
    return { goal: null, heightCm: null };
  }
  const inches = stats.heightFeet * 12 + stats.heightInches;
  return {
    goal: isGoal(stats.goal) ? stats.goal : null,
    heightCm:
      Number.isFinite(inches) && inches > 0 ? Math.round(inches * CM_PER_INCH * 10) / 10 : null,
  };
}

async function read(): Promise<Profile> {
  let storedGoal: string | null;
  let storedUnits: string | null;
  try {
    [storedGoal, storedUnits] = await Promise.all([
      AsyncStorage.getItem(PROFILE_GOAL_STORAGE_KEY),
      AsyncStorage.getItem(UNITS_STORAGE_KEY),
    ]);
  } catch {
    throw new ProfileError('storage', 'Your profile could not be loaded.');
  }
  const fallback = await setupFallback();
  return {
    goal: isGoal(storedGoal) ? storedGoal : (fallback.goal ?? DEFAULT_GOAL),
    units: isUnits(storedUnits) ? storedUnits : DEFAULT_UNITS,
    heightCm: fallback.heightCm,
  };
}

export const mockProfileService: ProfileService = {
  get: read,

  async update(patch: ProfileUpdate): Promise<Profile> {
    assertValidUpdate(patch);
    try {
      if (patch.goal !== undefined) {
        await AsyncStorage.setItem(PROFILE_GOAL_STORAGE_KEY, patch.goal);
      }
      if (patch.units !== undefined) {
        await AsyncStorage.setItem(UNITS_STORAGE_KEY, patch.units);
      }
    } catch {
      throw new ProfileError('storage', 'Your profile could not be saved.');
    }
    return read();
  },
};
