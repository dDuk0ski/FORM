import {
  buildSavedMealLogs,
  draftFromEntries,
  draftFromSavedMeal,
  draftTotals,
  itemSummary,
  mealSlotFor,
  savedMealTotals,
  suggestedName,
  validateSavedMeal,
  type SavedMealDraftItem,
} from '../savedMeals';
import type { FoodLogEntry } from '@/types/food';
import type { SavedMeal } from '@/types/savedMeal';

function entry(patch: Partial<FoodLogEntry>): FoodLogEntry {
  return {
    id: 'e1',
    food_id: 'f_oats',
    food_name: 'Oats, rolled, dry',
    date: '2026-12-06',
    logged_at: '2026-12-06T08:00:00Z',
    meal: 'breakfast',
    source: 'manual',
    serving_label: null,
    serving_quantity: null,
    grams: 80,
    nutrients: { kcal: 303.2, protein_g: 10.6, carb_g: 54.2, fat_g: 5.2 },
    ...patch,
  };
}

const item = (patch: Partial<SavedMealDraftItem>): SavedMealDraftItem => ({
  key: 'k1',
  food_id: 'f_oats',
  food_name: 'Oats',
  grams: '80',
  macros_per_100g: { kcal: 379, protein_g: 13.2, carb_g: 67.7, fat_g: 6.5 },
  ...patch,
});

const saved: SavedMeal = {
  id: 'sm1',
  name: 'My breakfast',
  meal: 'breakfast',
  created_at: '2026-12-01T08:00:00Z',
  items: [
    {
      food_id: 'f_oats',
      food_name: 'Oats',
      grams: 80,
      nutrients: { kcal: 303, protein_g: 10.6, carb_g: 54.2, fat_g: 5.2 },
    },
    {
      food_id: 'f_whey',
      food_name: 'Whey',
      grams: 30,
      nutrients: { kcal: 120, protein_g: 24, carb_g: null, fat_g: 1.8 },
    },
  ],
};

describe('draftFromEntries', () => {
  it('takes the foods of one meal, in order, with per-100 g macros worked back', () => {
    const items = draftFromEntries(
      [
        entry({ id: 'a' }),
        entry({ id: 'b', meal: 'lunch', food_id: 'f_rice' }),
        entry({
          id: 'c',
          food_id: 'f_whey',
          food_name: 'Whey',
          grams: 30,
          nutrients: { kcal: 120, protein_g: 24, carb_g: null, fat_g: 1.8 },
        }),
      ],
      'breakfast',
    );
    expect(items.map((i) => i.key)).toEqual(['a', 'c']);
    expect(items[0]!.grams).toBe('80');
    expect(items[0]!.macros_per_100g!.kcal).toBeCloseTo(379);
    expect(items[1]!.macros_per_100g!.carb_g).toBeNull();
  });

  it('is empty when nothing was logged at that meal', () => {
    expect(draftFromEntries([entry({})], 'dinner')).toEqual([]);
  });
});

describe('draftFromSavedMeal', () => {
  it('keeps the items and their grams', () => {
    const items = draftFromSavedMeal(saved);
    expect(items.map((i) => [i.food_id, i.grams])).toEqual([
      ['f_oats', '80'],
      ['f_whey', '30'],
    ]);
    expect(new Set(items.map((i) => i.key)).size).toBe(2);
  });
});

describe('validateSavedMeal', () => {
  it('returns the input to save', () => {
    const result = validateSavedMeal({
      id: 'sm1',
      name: '  Usual   breakfast ',
      meal: 'breakfast',
      items: [item({}), item({ key: 'k2', food_id: 'f_whey', grams: '30,5' })],
    });
    expect(result).toEqual({
      ok: true,
      input: {
        id: 'sm1',
        name: 'Usual breakfast',
        meal: 'breakfast',
        items: [
          { food_id: 'f_oats', grams: 80 },
          { food_id: 'f_whey', grams: 30.5 },
        ],
      },
    });
  });

  it('needs a name and at least one food', () => {
    const result = validateSavedMeal({ id: 'x', name: ' ', meal: null, items: [] });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.name).toBe('Give the meal a name.');
    expect(result.errors.items).toBe('Add at least one food.');
  });

  it('flags each item with bad grams by its key', () => {
    const result = validateSavedMeal({
      id: 'x',
      name: 'Meal',
      meal: null,
      items: [
        item({ key: 'a', grams: '' }),
        item({ key: 'b', grams: '0.5' }),
        item({ key: 'c', grams: '6000' }),
        item({ key: 'd' }),
      ],
    });
    expect(!result.ok && Object.keys(result.errors.grams ?? {})).toEqual(['a', 'b', 'c']);
  });

  it('limits the name and the number of foods', () => {
    const long = validateSavedMeal({
      id: 'x',
      name: 'x'.repeat(61),
      meal: null,
      items: [item({})],
    });
    expect(!long.ok && long.errors.name).toBeDefined();
    const many = validateSavedMeal({
      id: 'x',
      name: 'Feast',
      meal: null,
      items: Array.from({ length: 31 }, (_, i) => item({ key: `k${i}` })),
    });
    expect(!many.ok && many.errors.items).toMatch(/up to 30/);
  });
});

describe('logging a saved meal', () => {
  it('builds one manual log per item at the chosen meal and time', () => {
    let n = 0;
    const logs = buildSavedMealLogs(saved, 'snack', '2026-12-06T15:00:00Z', () => `id${++n}`);
    expect(logs).toEqual([
      {
        id: 'id1',
        food_id: 'f_oats',
        logged_at: '2026-12-06T15:00:00Z',
        grams: 80,
        meal: 'snack',
        source: 'manual',
        serving_label: null,
        serving_quantity: null,
      },
      {
        id: 'id2',
        food_id: 'f_whey',
        logged_at: '2026-12-06T15:00:00Z',
        grams: 30,
        meal: 'snack',
        source: 'manual',
        serving_label: null,
        serving_quantity: null,
      },
    ]);
  });

  it('uses the saved meal slot, else the time of day', () => {
    expect(mealSlotFor({ meal: 'dinner' }, new Date(2026, 11, 6, 8))).toBe('dinner');
    expect(mealSlotFor({ meal: null }, new Date(2026, 11, 6, 8))).toBe('breakfast');
    expect(mealSlotFor({ meal: null }, new Date(2026, 11, 6, 19))).toBe('dinner');
  });
});

describe('totals and summary', () => {
  it('adds known values and flags unknowns', () => {
    const totals = savedMealTotals(saved.items);
    expect(totals.kcal).toEqual({ value: 423, hasUnknown: false });
    expect(totals.carb_g).toEqual({ value: 54.2, hasUnknown: true });
  });

  it('draft totals skip items without valid grams', () => {
    const totals = draftTotals([item({}), item({ key: 'k2', grams: 'x' })]);
    expect(totals.kcal.value).toBeCloseTo(303.2);
  });

  it('summarises names', () => {
    expect(itemSummary([{ food_name: 'Oats, rolled' }, { food_name: 'Whey' }])).toBe('Oats, Whey');
    expect(itemSummary([1, 2, 3, 4, 5].map((n) => ({ food_name: `F${n}` })))).toBe(
      'F1, F2, F3 +2 more',
    );
  });

  it('suggests a name from the meal', () => {
    expect(suggestedName('breakfast')).toBe('My breakfast');
  });
});
