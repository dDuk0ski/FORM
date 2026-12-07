import type { TodayResponse } from '@/types/api';

// Example payload for GET /today.
export const todayFixture: TodayResponse = {
  date: '2026-10-09',
  targets: { kcal: 2680, protein_g: 175, carb_g: 300, fat_g: 85 },
  consumed: { kcal: 2068, protein_g: 127, carb_g: 242, fat_g: 61 },
  remaining: { kcal: 612, protein_g: 48, carb_g: 58, fat_g: 24 },
  tdee_estimate: 2710,
  target_source: 'adaptive',
  rationale: 'Weight trend fell 0.4 kg over 14 days on 2,560 kcal average.',
  readiness: { score: 71, advice: 'Normal session.' },
  protein_split: { meals_logged: 3, largest_meal_g: 52, advice: 'Aim for 40 g at dinner.' },
  micronutrient_flags: [{ nutrient: 'magnesium', pct_of_rda_7d: 55, confidence: 0.8 }],
  log_quality: 0.82,
  day_type: 'training',
  adjustment: { kcal: 250, carb_g: 62, reason: 'Training day: +250 kcal from carbs.' },
  explanation: {
    base_kcal: 2430,
    tdee_estimate: 2710,
    goal_delta_kcal: -280,
    day_adjustment_kcal: 250,
    trend_weight_change_kg_14d: -0.4,
    days_logged_14d: 12,
  },
  stub: true,
};
