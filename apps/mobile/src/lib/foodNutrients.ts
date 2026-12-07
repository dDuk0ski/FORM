// The twelve nutrients the app tracks, as a user enters them for a food (manual entry and the
// nutrition label scan). Codes are nutrients.code in the database; units are what a US label
// prints and what the app shows.

export const FOOD_NUTRIENT_CODES = [
  'energy_kcal',
  'protein',
  'carbohydrate',
  'fat',
  'fiber',
  'sodium',
  'potassium',
  'calcium',
  'iron',
  'magnesium',
  'vitamin_c',
  'vitamin_d',
] as const;
export type FoodNutrientCode = (typeof FOOD_NUTRIENT_CODES)[number];

export type NutrientUnit = 'kcal' | 'g' | 'mg' | 'µg';

export interface FoodNutrientField {
  code: FoodNutrientCode;
  label: string;
  unit: NutrientUnit;
  /** Calories and macros: shown first. The rest sit under "More nutrients". */
  primary: boolean;
}

export const FOOD_NUTRIENT_FIELDS: readonly FoodNutrientField[] = [
  { code: 'energy_kcal', label: 'Calories', unit: 'kcal', primary: true },
  { code: 'protein', label: 'Protein', unit: 'g', primary: true },
  { code: 'carbohydrate', label: 'Carbs', unit: 'g', primary: true },
  { code: 'fat', label: 'Fat', unit: 'g', primary: true },
  { code: 'fiber', label: 'Fiber', unit: 'g', primary: false },
  { code: 'sodium', label: 'Sodium', unit: 'mg', primary: false },
  { code: 'potassium', label: 'Potassium', unit: 'mg', primary: false },
  { code: 'calcium', label: 'Calcium', unit: 'mg', primary: false },
  { code: 'iron', label: 'Iron', unit: 'mg', primary: false },
  { code: 'magnesium', label: 'Magnesium', unit: 'mg', primary: false },
  { code: 'vitamin_c', label: 'Vitamin C', unit: 'mg', primary: false },
  { code: 'vitamin_d', label: 'Vitamin D', unit: 'µg', primary: false },
];

export function nutrientField(code: FoodNutrientCode): FoodNutrientField {
  const field = FOOD_NUTRIENT_FIELDS.find((item) => item.code === code);
  if (!field) throw new Error(`Unknown nutrient ${code}`);
  return field;
}

/** Grams in one of `unit`, for checking that a nutrient is not heavier than the food. */
export const GRAMS_PER_UNIT: Record<Exclude<NutrientUnit, 'kcal'>, number> = {
  g: 1,
  mg: 0.001,
  µg: 0.000001,
};

/** Per-100 g amounts. Null is unknown (is_known = false), never 0. */
export type NutrientAmounts = Record<FoodNutrientCode, number | null>;

export function emptyNutrientAmounts(): NutrientAmounts {
  return Object.fromEntries(FOOD_NUTRIENT_CODES.map((code) => [code, null])) as NutrientAmounts;
}
