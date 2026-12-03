import { todayLocal } from '@/lib/dates';
import type { IsoDate, PantryItemId } from '@/types/api';
import type { CookPantryItem } from '@/types/cook';

// SAMPLE pantry for the Cook screens in mock mode (the default). Shaped like pantry_items rows.
//
// food_id is the USDA id the recipe library uses for the same food, so recipes can match the
// pantry. null where no library recipe uses that food. Expiry is counted in days from today, so
// the "use soon" foods stay soon whenever the app is opened.

const SAMPLE: [
  id: string,
  name: string,
  grams: number,
  days: number | null, // days until it expires; null = keeps
  category: string,
  foodId: string | null,
][] = [
  ['chicken', 'Chicken', 900, 1, 'meat', '171077'],
  ['ground-beef', 'Ground beef', 500, 2, 'meat', '174030'],
  ['eggs', 'Eggs', 600, 14, 'dairy', '171287'],
  ['milk', 'Milk', 1000, 5, 'dairy', '171267'],
  ['cheddar', 'Cheddar', 300, 30, 'dairy', '173414'],
  ['parmesan', 'Parmesan', 150, 60, 'dairy', '171247'],
  ['onion', 'Onion', 600, 21, 'produce', '170000'],
  ['garlic', 'Garlic', 120, 30, 'produce', null],
  ['tomatoes', 'Tomatoes', 500, 5, 'produce', '170457'],
  ['carrots', 'Carrots', 500, 14, 'produce', '170393'],
  ['celery', 'Celery', 400, 10, 'produce', '169988'],
  ['green-pepper', 'Green pepper', 300, 7, 'produce', '170427'],
  ['red-pepper', 'Red pepper', 300, 7, 'produce', '170108'],
  ['spinach', 'Spinach', 250, 2, 'produce', '168462'],
  ['broccoli', 'Broccoli', 350, 4, 'produce', '170379'],
  ['mushrooms', 'Mushrooms', 250, 3, 'produce', '169251'],
  ['potatoes', 'Potatoes', 1500, 30, 'produce', '170026'],
  ['corn', 'Corn', 450, null, 'frozen', '168398'],
  ['pasta', 'Pasta', 1000, null, 'grains', '169736'],
  ['brown-rice', 'Brown rice', 2000, null, 'grains', '169704'],
  ['tortillas', 'Tortillas', 400, 12, 'grains', '175037'],
  ['lentils', 'Lentils', 800, null, 'legumes', '172420'],
  ['black-beans', 'Black beans', 800, null, 'legumes', '173735'],
  ['tomato-sauce', 'Tomato sauce', 450, null, 'pantry', '170054'],
  ['ground-turkey', 'Ground turkey', 500, 2, 'meat', '171505'],
  ['salmon', 'Salmon', 400, 3, 'fish', '175167'],
  ['tuna', 'Tuna', 300, null, 'fish', '173709'],
  ['tofu', 'Tofu', 400, 8, 'protein', null],
  ['mozzarella', 'Mozzarella', 250, 14, 'dairy', '170847'],
  ['greek-yogurt', 'Greek yogurt', 500, 6, 'dairy', '170894'],
  ['sour-cream', 'Sour cream', 200, 10, 'dairy', '171256'],
  ['butter', 'Butter', 250, 45, 'dairy', '173410'],
  ['romaine', 'Romaine', 300, 4, 'produce', '169247'],
  ['cabbage', 'Cabbage', 900, 21, 'produce', '169975'],
  ['green-beans', 'Green beans', 400, 5, 'produce', '169961'],
  ['zucchini', 'Zucchini', 400, 6, 'produce', '169291'],
  ['cucumber', 'Cucumber', 300, 6, 'produce', null],
  ['scallions', 'Scallions', 100, 5, 'produce', '170005'],
  ['peas', 'Peas', 500, null, 'frozen', '170016'],
  ['sweet-potato', 'Sweet potato', 600, 21, 'produce', null],
  ['avocado', 'Avocado', 300, 3, 'produce', '171705'],
  ['apples', 'Apples', 700, 21, 'produce', '171688'],
  ['bananas', 'Bananas', 600, 4, 'produce', '173944'],
  ['lemons', 'Lemons', 250, 21, 'produce', '167747'], // the library has lemon juice
  ['chickpeas', 'Chickpeas', 800, null, 'legumes', '173757'],
  ['kidney-beans', 'Kidney beans', 800, null, 'legumes', '174285'],
  ['white-rice', 'White rice', 1500, null, 'grains', '168878'],
  ['egg-noodles', 'Egg noodles', 450, null, 'grains', '169732'],
  ['bread', 'Bread', 600, 6, 'grains', '172688'],
  ['oats', 'Oats', 1000, null, 'grains', '173904'],
  ['peanut-butter', 'Peanut butter', 450, null, 'pantry', null],
  ['walnuts', 'Walnuts', 200, null, 'nuts', '170187'],
  ['honey', 'Honey', 350, null, 'pantry', '169640'],
  ['raisins', 'Raisins', 250, null, 'pantry', '168165'],
];

/**
 * Calories per 100 g, by pantry item id (rough USDA values), for the bubble colours.
 * Not part of a pantry row: with the real database, calories come from the food
 * (the food_macros view, by food_id).
 */
export const SAMPLE_KCAL: Record<PantryItemId, number> = {
  chicken: 120,
  'ground-beef': 176,
  eggs: 143,
  milk: 50,
  cheddar: 403,
  parmesan: 431,
  onion: 40,
  garlic: 149,
  tomatoes: 18,
  carrots: 41,
  celery: 14,
  'green-pepper': 20,
  'red-pepper': 31,
  spinach: 23,
  broccoli: 34,
  mushrooms: 22,
  potatoes: 77,
  corn: 88,
  pasta: 371,
  'brown-rice': 123,
  tortillas: 312,
  lentils: 352,
  'black-beans': 132,
  'tomato-sauce': 24,
  'ground-turkey': 148,
  salmon: 208,
  tuna: 116,
  tofu: 144,
  mozzarella: 254,
  'greek-yogurt': 59,
  'sour-cream': 181,
  butter: 717,
  romaine: 17,
  cabbage: 25,
  'green-beans': 31,
  zucchini: 17,
  cucumber: 15,
  scallions: 32,
  peas: 77,
  'sweet-potato': 86,
  avocado: 160,
  apples: 52,
  bananas: 89,
  lemons: 29,
  chickpeas: 164,
  'kidney-beans': 127,
  'white-rice': 130,
  'egg-noodles': 138,
  bread: 252,
  oats: 379,
  'peanut-butter': 588,
  walnuts: 654,
  honey: 304,
  raisins: 299,
};

function addDays(date: IsoDate, days: number): IsoDate {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** The sample pantry, with expiry dates counted from `today` (defaults to the device's day). */
export function cookPantryFixture(today: IsoDate = todayLocal()): CookPantryItem[] {
  return SAMPLE.map(([id, name, grams, days, category, foodId]) => ({
    id,
    user_id: 'u1',
    name,
    quantity: grams,
    unit: 'g',
    expiration_date: days === null ? null : addDays(today, days),
    category,
    grams,
    food_id: foodId,
  }));
}
