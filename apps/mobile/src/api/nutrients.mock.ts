import { sumDailyNutrients } from '@/lib/dailyNutrients';
import type { NutrientService } from '@/types/nutrients';

// Sample day for mock mode, with the real Daily Values. Not tied to the mock food log: the
// mock foods carry macros only.
const REFERENCES = [
  { code: 'fiber', name: 'Fiber', unit: 'g', rda: 28, upper_limit: null },
  { code: 'sodium', name: 'Sodium', unit: 'mg', rda: null, upper_limit: 2300 },
  { code: 'potassium', name: 'Potassium', unit: 'mg', rda: 4700, upper_limit: null },
  { code: 'calcium', name: 'Calcium', unit: 'mg', rda: 1300, upper_limit: null },
  { code: 'iron', name: 'Iron', unit: 'mg', rda: 18, upper_limit: null },
  { code: 'magnesium', name: 'Magnesium', unit: 'mg', rda: 420, upper_limit: null },
  { code: 'vitamin_c', name: 'Vitamin C', unit: 'mg', rda: 90, upper_limit: null },
  { code: 'vitamin_d', name: 'Vitamin D', unit: 'µg', rda: 20, upper_limit: null },
];
const SAMPLE = [
  { code: 'fiber', amount: 17.5 },
  { code: 'sodium', amount: 1640 },
  { code: 'potassium', amount: 2380 },
  { code: 'calcium', amount: 720 },
  { code: 'iron', amount: 11.2 },
  { code: 'magnesium', amount: 198 },
  { code: 'vitamin_c', amount: 64 },
  { code: 'vitamin_d', amount: 3.1 },
  { code: 'vitamin_d', amount: null },
];

export const mockNutrientService: NutrientService = {
  async daily() {
    return sumDailyNutrients(SAMPLE, REFERENCES);
  },
};
