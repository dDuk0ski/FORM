import {
  formatMealKcal,
  mealKcalTotals,
  parseMeal,
  formatKcalGrouped,
  kcalSummary,
  EMPTY_MACROS,
  EMPTY_TOTALS,
  buildCustomGramsLog,
  buildServingLog,
  defaultMeal,
  formatGrams,
  formatKcal,
  formatNutrient,
  formatNutrientTotal,
  formatQuantity,
  formatTotalAgainstTarget,
  hydrateLogEntry,
  macrosForServing,
  mealLabel,
  newEntryId,
  parseGrams,
  parseQuantity,
  scaleMacros,
  scaleNutrient,
  servingGrams,
  sumMacros,
  sumNutrient,
  targetProgress,
} from '@/lib/nutrition';
import type { Food, FoodLogEntry } from '@/types/food';

// Clean numbers so expected values are exact by hand.
const food: Food = {
  id: 'f_test',
  name: 'Test food',
  brand: null,
  macros_per_100g: { kcal: 200, protein_g: 10, carb_g: 20, fat_g: 5 },
  servings: [
    { id: 'piece', label: '1 piece (40 g)', grams: 40 },
    { id: '100g', label: '100 g', grams: 100 },
  ],
};
const piece = food.servings[0]!;
const hundred = food.servings[1]!;

describe('scaleMacros', () => {
  it('returns the per-100 g values for 100 g', () => {
    expect(scaleMacros(food.macros_per_100g, 100)).toEqual(food.macros_per_100g);
  });

  it('scales every nutrient by grams / 100', () => {
    expect(scaleMacros(food.macros_per_100g, 60)).toEqual({
      kcal: 120,
      protein_g: 6,
      carb_g: 12,
      fat_g: 3,
    });
  });

  it('rounds to one decimal', () => {
    // 89 kcal per 100 g x 118 g = 105.02
    expect(scaleMacros({ kcal: 89, protein_g: 1.1, carb_g: 22.8, fat_g: 0.3 }, 118)).toEqual({
      kcal: 105,
      protein_g: 1.3,
      carb_g: 26.9,
      fat_g: 0.4,
    });
  });

  it('returns zeros for zero grams', () => {
    expect(scaleMacros(food.macros_per_100g, 0)).toEqual(EMPTY_MACROS);
  });
});

describe('servings', () => {
  it('multiplies serving grams by quantity', () => {
    expect(servingGrams(piece, 1.5)).toBe(60);
    expect(servingGrams(hundred, 2)).toBe(200);
  });

  it('computes macros for a serving and quantity', () => {
    expect(macrosForServing(food, piece, 1.5)).toEqual({
      kcal: 120,
      protein_g: 6,
      carb_g: 12,
      fat_g: 3,
    });
  });

  it('gives the same nutrition for 100 g and for the equivalent number of pieces', () => {
    expect(macrosForServing(food, piece, 2.5)).toEqual(macrosForServing(food, hundred, 1));
  });
});

/** A total where every contributing entry was known. */
const known = (value: number) => ({ value, hasUnknown: false });

describe('sumMacros', () => {
  it('is zero for an empty list', () => {
    expect(sumMacros([])).toEqual(EMPTY_TOTALS);
  });

  it('adds each nutrient', () => {
    expect(
      sumMacros([
        { kcal: 100, protein_g: 5, carb_g: 10, fat_g: 2 },
        { kcal: 50, protein_g: 1, carb_g: 3, fat_g: 4 },
      ]),
    ).toEqual({ kcal: known(150), protein_g: known(6), carb_g: known(13), fat_g: known(6) });
  });

  it('does not leak floating point noise', () => {
    const total = sumMacros([
      { kcal: 0.1, protein_g: 0.1, carb_g: 0.1, fat_g: 0.1 },
      { kcal: 0.2, protein_g: 0.2, carb_g: 0.2, fat_g: 0.2 },
    ]);
    expect(total.kcal.value).toBe(0.3);
    expect(total.protein_g.value).toBe(0.3);
  });

  it('equals the sum of the entries it is built from', () => {
    const a = hydrateLogEntry(servingLog('a', piece, 1), food);
    const b = hydrateLogEntry(servingLog('b', hundred, 2), food);
    expect(sumMacros([a.nutrients, b.nutrients])).toEqual({
      kcal: known(80 + 400),
      protein_g: known(4 + 20),
      carb_g: known(8 + 40),
      fat_g: known(2 + 10),
    });
  });
});

// Test-only food: protein is unknown (null). Not sample data, so it never reaches the app.
const unknownProteinFood: Food = {
  id: 'f_test_unknown',
  name: 'Food with unknown protein',
  brand: null,
  macros_per_100g: { kcal: 100, protein_g: null, carb_g: 20, fat_g: 1 },
  servings: [{ id: '100g', label: '100 g', grams: 100 }],
};

describe('unknown nutrients', () => {
  it('keeps an unknown value null when scaling, never 0', () => {
    expect(scaleNutrient(null, 150)).toBeNull();
    expect(scaleMacros(unknownProteinFood.macros_per_100g, 250)).toEqual({
      kcal: 250,
      protein_g: null,
      carb_g: 50,
      fat_g: 2.5,
    });
  });

  it('keeps an unknown value null even for zero grams', () => {
    expect(scaleNutrient(null, 0)).toBeNull();
  });

  it('totals all-known values with no unknown flag', () => {
    expect(sumNutrient([1, 2.5])).toEqual({ value: 3.5, hasUnknown: false });
  });

  it('totals known values only when some are unknown, and flags the total as partial', () => {
    expect(sumNutrient([10, null, 5])).toEqual({ value: 15, hasUnknown: true });
  });

  it('has no value at all when every entry is unknown', () => {
    expect(sumNutrient([null, null])).toEqual({ value: null, hasUnknown: true });
  });

  it('never counts a log of an unknown-protein food as 0 in the totals', () => {
    const unknownEntry = hydrateLogEntry(
      buildCustomGramsLog({
        id: 'u',
        food: unknownProteinFood,
        grams: 200,
        loggedAt: '2026-10-16T12:00:00.000Z',
        meal: 'lunch',
      }),
      unknownProteinFood,
    );
    // The mock service joins logs with hydrateLogEntry, so the null passes through untouched.
    expect(unknownEntry.nutrients.protein_g).toBeNull();

    const knownEntry = hydrateLogEntry(servingLog('k', hundred, 1), food);
    const totals = sumMacros([unknownEntry.nutrients, knownEntry.nutrients]);
    expect(totals.protein_g).toEqual({ value: 10, hasUnknown: true });
    expect(totals.kcal).toEqual(known(200 + 200));
    expect(sumMacros([unknownEntry.nutrients]).protein_g).toEqual({
      value: null,
      hasUnknown: true,
    });
  });
});

describe('formatNutrient', () => {
  it('shows a known value with its unit', () => {
    expect(formatNutrient(105.4, 'kcal')).toEqual({
      text: '105 kcal',
      accessibilityLabel: '105 calories',
    });
    expect(formatNutrient(1.25, 'g')).toEqual({ text: '1.3 g', accessibilityLabel: '1.3 grams' });
  });

  it('shows a known zero as 0', () => {
    expect(formatNutrient(0, 'g').text).toBe('0 g');
  });

  it('shows an unknown value as a dash, read as "unknown"', () => {
    expect(formatNutrient(null, 'g')).toEqual({ text: '—', accessibilityLabel: 'unknown' });
    expect(formatNutrient(null, 'kcal')).toEqual({ text: '—', accessibilityLabel: 'unknown' });
  });

  it('marks a partial total with a plus', () => {
    expect(formatNutrientTotal({ value: 120, hasUnknown: true }, 'g')).toEqual({
      text: '120 g+',
      accessibilityLabel: 'at least 120 grams, some entries unknown',
    });
  });

  it('shows a total with nothing known as a dash, not a partial 0', () => {
    expect(formatNutrientTotal({ value: null, hasUnknown: true }, 'g')).toEqual({
      text: '—',
      accessibilityLabel: 'unknown',
    });
  });

  it('formats a total against its target, marking partial and unknown totals', () => {
    expect(formatTotalAgainstTarget(known(105), 2680, 'kcal')).toEqual({
      text: '105 / 2680 kcal',
      accessibilityLabel: '105 calories, target 2680 calories',
    });
    expect(formatTotalAgainstTarget({ value: 120, hasUnknown: true }, 175, 'g')).toEqual({
      text: '120+ / 175 g',
      accessibilityLabel: 'at least 120 grams, some entries unknown, target 175 grams',
    });
    expect(formatTotalAgainstTarget({ value: null, hasUnknown: true }, 175, 'g')).toEqual({
      text: '— / 175 g',
      accessibilityLabel: 'unknown, target 175 grams',
    });
  });
});

describe('parseQuantity', () => {
  it.each([
    ['1', 1],
    ['1.5', 1.5],
    ['.5', 0.5],
    ['1,5', 1.5],
    ['  2 ', 2],
    ['0.1', 0.1],
    ['100', 100],
  ])('accepts %j', (input, expected) => {
    expect(parseQuantity(input)).toEqual({ ok: true, value: expected });
  });

  it.each(['', '   ', 'abc', '-1', '0', '0.05', '1e3', '1.2.3', '1 2', '+1', '100.1', '101'])(
    'rejects %j with a message',
    (input) => {
      const result = parseQuantity(input);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.length).toBeGreaterThan(0);
      }
    },
  );

  it('asks for an amount when empty', () => {
    expect(parseQuantity('')).toEqual({ ok: false, error: 'Enter an amount.' });
  });

  it('caps a single entry at 5000 g', () => {
    expect(parseQuantity('50', hundred)).toEqual({ ok: true, value: 50 });
    const tooBig = parseQuantity('51', hundred);
    expect(tooBig.ok).toBe(false);
    if (!tooBig.ok) {
      expect(tooBig.error).toContain('5000');
    }
  });
});

describe('targetProgress', () => {
  it('returns the fraction of the target reached', () => {
    expect(targetProgress(50, 100)).toBe(0.5);
    expect(targetProgress(120, 100)).toBe(1.2);
    expect(targetProgress(0, 100)).toBe(0);
  });

  it('returns null when there is no usable target', () => {
    expect(targetProgress(50, undefined)).toBeNull();
    expect(targetProgress(50, null)).toBeNull();
    expect(targetProgress(50, 0)).toBeNull();
    expect(targetProgress(50, -10)).toBeNull();
  });
});

describe('parseGrams', () => {
  it('accepts whole and decimal grams', () => {
    expect(parseGrams('100')).toEqual({ ok: true, value: 100 });
    expect(parseGrams(' 62,5 ')).toEqual({ ok: true, value: 62.5 });
    expect(parseGrams('.5')).toEqual({ ok: false, error: 'Amount must be at least 1 g.' });
  });

  it('rejects empty, non-numeric, too small and too large amounts', () => {
    expect(parseGrams('')).toEqual({ ok: false, error: 'Enter an amount.' });
    expect(parseGrams('abc').ok).toBe(false);
    expect(parseGrams('1e3').ok).toBe(false);
    expect(parseGrams('0').ok).toBe(false);
    expect(parseGrams('5000').ok).toBe(true);
    expect(parseGrams('5000.1').ok).toBe(false);
  });
});

describe('buildServingLog', () => {
  it('stores food id, grams and the serving, with no name or nutrient copies', () => {
    expect(buildServingLog(logInput('11111111-1111-4111-8111-111111111111', piece, 1.5))).toEqual({
      id: '11111111-1111-4111-8111-111111111111',
      food_id: 'f_test',
      logged_at: '2026-10-16T14:30:00.000Z',
      grams: 60,
      meal: 'lunch',
      source: 'manual',
      serving_label: '1 piece (40 g)',
      serving_quantity: 1.5,
    });
  });

  it('never includes a user id', () => {
    expect(Object.keys(buildServingLog(logInput('x', piece, 1)))).not.toContain('user_id');
  });
});

describe('buildCustomGramsLog', () => {
  it('stores the grams with no serving', () => {
    expect(
      buildCustomGramsLog({
        id: 'x',
        food,
        grams: 62.54,
        loggedAt: '2026-10-16T14:30:00.000Z',
        meal: 'snack',
      }),
    ).toEqual({
      id: 'x',
      food_id: 'f_test',
      logged_at: '2026-10-16T14:30:00.000Z',
      grams: 62.5,
      meal: 'snack',
      source: 'manual',
      serving_label: null,
      serving_quantity: null,
    });
  });
});

describe('hydrateLogEntry', () => {
  it('joins the food name and calculates nutrients from the grams', () => {
    const entry = hydrateLogEntry(servingLog('le_1', piece, 1.5), food);
    expect(entry).toMatchObject({
      id: 'le_1',
      food_id: 'f_test',
      food_name: 'Test food',
      grams: 60,
      meal: 'lunch',
      source: 'manual',
      serving_label: '1 piece (40 g)',
      serving_quantity: 1.5,
      nutrients: { kcal: 120, protein_g: 6, carb_g: 12, fat_g: 3 },
    });
  });

  it('derives the local day from logged_at', () => {
    const noon = new Date(2026, 9, 16, 12, 0, 0).toISOString();
    const log = { ...servingLog('le_1', piece, 1), logged_at: noon };
    expect(hydrateLogEntry(log, food).date).toBe('2026-10-16');
  });

  it('scales custom grams the same way', () => {
    const log = buildCustomGramsLog({
      id: 'x',
      food,
      grams: 150,
      loggedAt: '2026-10-16T14:30:00.000Z',
      meal: 'dinner',
    });
    expect(hydrateLogEntry(log, food).nutrients).toEqual({
      kcal: 300,
      protein_g: 15,
      carb_g: 30,
      fat_g: 7.5,
    });
  });
});

describe('newEntryId', () => {
  it('returns a different id every time', () => {
    const ids = new Set(Array.from({ length: 1000 }, () => newEntryId()));
    expect(ids.size).toBe(1000);
  });

  it('returns a valid version 4 UUID, because food_logs.id is a uuid column', () => {
    for (let index = 0; index < 50; index += 1) {
      expect(newEntryId()).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    }
  });
});

describe('meals', () => {
  it('suggests a meal from the hour of day', () => {
    expect(defaultMeal(new Date(2026, 9, 16, 8))).toBe('breakfast');
    expect(defaultMeal(new Date(2026, 9, 16, 12))).toBe('lunch');
    expect(defaultMeal(new Date(2026, 9, 16, 18))).toBe('dinner');
    expect(defaultMeal(new Date(2026, 9, 16, 23))).toBe('snack');
  });

  it('capitalizes meal labels', () => {
    expect(mealLabel('breakfast')).toBe('Breakfast');
  });
});

describe('formatting', () => {
  it('formats quantities without float noise', () => {
    expect(formatQuantity(1.5000000001)).toBe('1.5');
    expect(formatQuantity(2)).toBe('2');
    expect(formatQuantity(0.1 + 0.2)).toBe('0.3');
  });

  it('formats grams with at most one decimal', () => {
    expect(formatGrams(12)).toBe('12');
    expect(formatGrams(12.34)).toBe('12.3');
  });

  it('rounds calories to whole numbers', () => {
    expect(formatKcal(104.6)).toBe('105');
    expect(formatKcal(0)).toBe('0');
  });

  it('never prints float noise or more than one decimal for grams', () => {
    expect(formatGrams(-45.40000000000006)).toBe('-45.4');
    expect(formatGrams(45.40000000000006)).toBe('45.4');
    expect(formatGrams(12.06)).toBe('12.1');
    expect(formatGrams(12.04)).toBe('12');
    expect(formatGrams(0)).toBe('0');
    expect(formatGrams(-0.04)).toBe('0');
    expect(formatGrams(123456.789)).toBe('123456.8');
  });

  it('rounds noisy, negative and large calorie values', () => {
    expect(formatKcal(260.86000000000001)).toBe('261');
    expect(formatKcal(-45.6)).toBe('-46');
    expect(formatKcalGrouped(2092.5)).toBe('2,093');
    expect(formatKcalGrouped(2448)).toBe('2,448');
    expect(formatKcalGrouped(0)).toBe('0');
    expect(formatKcalGrouped(1234567.4)).toBe('1,234,567');
  });
});

function logInput(id: string, serving: typeof piece, quantity: number) {
  return {
    id,
    food,
    serving,
    quantity,
    loggedAt: '2026-10-16T14:30:00.000Z',
    meal: 'lunch' as const,
  };
}

function servingLog(id: string, serving: typeof piece, quantity: number) {
  return buildServingLog(logInput(id, serving, quantity));
}

describe('kcalSummary', () => {
  it('shows kcal left and eaten of target when every entry is known', () => {
    expect(kcalSummary({ value: 1605, hasUnknown: false }, 2680)).toEqual({
      headline: { text: '1,075 kcal left', accessibilityLabel: '1,075 calories left' },
      detail: '1,605 eaten of 2,680',
    });
    expect(kcalSummary({ value: 0, hasUnknown: false }, 2680)?.headline.text).toBe(
      '2,680 kcal left',
    );
  });

  it('says how far over the target the day is', () => {
    expect(kcalSummary({ value: 3000, hasUnknown: false }, 2680)?.headline.text).toBe(
      '320 kcal over',
    );
  });

  it('gives no left number when some calories are unknown', () => {
    const summary = kcalSummary({ value: 120, hasUnknown: true }, 2680);
    expect(summary?.headline.text).toBe('120 kcal+ eaten');
    expect(summary?.detail).toBe('of 2,680 · some calories unknown');
    expect(summary?.headline.text).not.toMatch(/left/);
  });

  it('shows a dash, never 0, when no calories are known', () => {
    const summary = kcalSummary({ value: null, hasUnknown: true }, 2680);
    expect(summary?.headline.text).toBe('— eaten');
    expect(summary?.headline.text).not.toMatch(/0/);
  });

  it('is null without a usable target', () => {
    expect(kcalSummary({ value: 100, hasUnknown: false }, undefined)).toBeNull();
    expect(kcalSummary({ value: 100, hasUnknown: false }, 0)).toBeNull();
  });

  it('groups thousands', () => {
    expect(formatKcalGrouped(999)).toBe('999');
    expect(formatKcalGrouped(1000)).toBe('1,000');
    expect(formatKcalGrouped(12345.6)).toBe('12,346');
  });
});

describe('mealKcalTotals', () => {
  const entry = (meal: FoodLogEntry['meal'], kcal: number | null, id: string): FoodLogEntry => ({
    id,
    food_id: 'f_x',
    food_name: 'X',
    date: '2026-10-31',
    logged_at: '2026-10-31T12:00:00.000Z',
    meal,
    source: 'manual',
    serving_label: null,
    serving_quantity: null,
    grams: 100,
    nutrients: { kcal, protein_g: 1, carb_g: 1, fat_g: 1 },
  });

  it('sums each meal separately', () => {
    const totals = mealKcalTotals([
      entry('breakfast', 300, 'a'),
      entry('breakfast', 120, 'b'),
      entry('dinner', 530, 'c'),
    ]);
    expect(formatMealKcal(totals.breakfast).text).toBe('420 kcal');
    expect(formatMealKcal(totals.dinner).text).toBe('530 kcal');
  });

  it('marks a meal partial when one entry is unknown, and never counts it as 0', () => {
    const totals = mealKcalTotals([entry('lunch', 120, 'a'), entry('lunch', null, 'b')]);
    expect(totals.lunch).toEqual({ entries: 2, kcal: { value: 120, hasUnknown: true } });
    expect(formatMealKcal(totals.lunch).text).toBe('120 kcal+');
  });

  it('shows a dash when every entry in a meal is unknown', () => {
    const totals = mealKcalTotals([entry('snack', null, 'a')]);
    expect(formatMealKcal(totals.snack).text).toBe('—');
  });

  it('shows 0 kcal only for a meal with no entries', () => {
    const totals = mealKcalTotals([entry('lunch', null, 'a')]);
    expect(totals.breakfast.entries).toBe(0);
    expect(formatMealKcal(totals.breakfast).text).toBe('0 kcal');
    expect(formatMealKcal(totals.lunch).text).not.toBe('0 kcal');
  });
});

describe('parseMeal', () => {
  it('accepts meal values and rejects anything else', () => {
    expect(parseMeal('dinner')).toBe('dinner');
    expect(parseMeal('snack')).toBe('snack');
    expect(parseMeal('Snacks')).toBeUndefined();
    expect(parseMeal(undefined)).toBeUndefined();
    expect(parseMeal(['dinner'])).toBeUndefined();
  });
});
