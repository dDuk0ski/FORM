import { todayLocal } from '@/lib/dates';
import { sumMacros } from '@/lib/nutrition';
import { todayFixture } from '@/mocks';
import type { Macros, TodayResponse } from '@/types/api';

import { foodService } from './foods';
import { setupApi } from './setup';

/**
 * GET /today in mock mode, so the demo day responds: what was logged today in the (mock) food log,
 * against the targets chosen in setup when there are any. Only the log counts, so Today and the Log
 * food screen always show the same total.
 */
export async function mockToday(): Promise<TodayResponse> {
  const [entries, setup] = await Promise.all([
    foodService.listLogEntries(todayLocal()).catch(() => []),
    setupApi.get().catch(() => ({})),
  ]);
  const logged = sumMacros(entries.map((entry) => entry.nutrients));
  const consumed: Macros = {
    kcal: logged.kcal.value ?? 0,
    protein_g: logged.protein_g.value ?? 0,
    carb_g: logged.carb_g.value ?? 0,
    fat_g: logged.fat_g.value ?? 0,
  };
  const chosen = 'targets' in setup ? setup.targets : undefined;
  const targets: Macros = chosen
    ? { kcal: chosen.calories, protein_g: chosen.proteinG, carb_g: chosen.carbsG, fat_g: chosen.fatG }
    : todayFixture.targets;
  // targets picked in setup are a starting estimate (Mifflin-St Jeor), not sample values, so the
  // sample's training-day adjustment and breakdown don't apply to them
  const { stub, ...rest } = todayFixture;
  const base = chosen
    ? {
        ...rest,
        target_source: 'formula' as const,
        day_type: 'none' as const,
        adjustment: null,
        explanation: null,
      }
    : { ...rest, stub };
  return {
    ...base,
    targets,
    consumed,
    remaining: {
      kcal: targets.kcal - consumed.kcal,
      protein_g: targets.protein_g - consumed.protein_g,
      carb_g: targets.carb_g - consumed.carb_g,
      fat_g: targets.fat_g - consumed.fat_g,
    },
  };
}
