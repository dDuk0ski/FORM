import { todayLocal } from '@/lib/dates';
import { sumMacros } from '@/lib/nutrition';
import { todayFixture } from '@/mocks';
import type { Macros, TodayResponse } from '@/types/api';

import { foodService } from './foods';
import { setupApi } from './setup';

/**
 * GET /today in mock mode, so the demo day responds: the fixture's day so far, plus whatever was
 * logged today in the (mock) food log, against the targets chosen in setup when there are any.
 */
export async function mockToday(): Promise<TodayResponse> {
  const [entries, setup] = await Promise.all([
    foodService.listLogEntries(todayLocal()).catch(() => []),
    setupApi.get().catch(() => ({})),
  ]);
  const logged = sumMacros(entries.map((entry) => entry.nutrients));
  const base = todayFixture.consumed;
  const consumed: Macros = {
    kcal: base.kcal + (logged.kcal.value ?? 0),
    protein_g: base.protein_g + (logged.protein_g.value ?? 0),
    carb_g: base.carb_g + (logged.carb_g.value ?? 0),
    fat_g: base.fat_g + (logged.fat_g.value ?? 0),
  };
  const chosen = 'targets' in setup ? setup.targets : undefined;
  const targets: Macros = chosen
    ? { kcal: chosen.calories, protein_g: chosen.proteinG, carb_g: chosen.carbsG, fat_g: chosen.fatG }
    : todayFixture.targets;
  return {
    ...todayFixture,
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
