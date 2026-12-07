import {
  emptyFoodEntry,
  formatAmount,
  hasSecondaryValues,
  parseAmount,
  perServingToPer100g,
  servingLabelFor,
  validateFoodEntry,
  valuesFromLabel,
  type FoodEntryValues,
} from '../foodEntry';
import { parseNutritionLabel } from '../nutritionLabel';

const extra = { id: 'food-1', dataTier: 'manual' as const };

function form(
  patch: Partial<Omit<FoodEntryValues, 'nutrients'>> & {
    nutrients?: Partial<FoodEntryValues['nutrients']>;
  },
): FoodEntryValues {
  const base = emptyFoodEntry();
  return { ...base, ...patch, nutrients: { ...base.nutrients, ...patch.nutrients } };
}

const bar = form({
  name: '  Oat   bar ',
  brand: ' Acme ',
  servingGrams: '40',
  servingLabel: '1 bar',
  nutrients: { energy_kcal: '180', protein: '6', carbohydrate: '24', fat: '6,5' },
});

describe('parseAmount', () => {
  it.each([
    ['12', 12],
    ['12.5', 12.5],
    ['12,5', 12.5],
    [' 7 ', 7],
    ['.5', 0.5],
    ['0', 0],
  ])('%j → %d', (text, value) => expect(parseAmount(text)).toBe(value));

  it('is null (unknown) when blank', () => {
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('   ')).toBeNull();
  });

  it.each(['-3', 'abc', '1.2.3', '12g', '1e3'])('%j is NaN', (text) => {
    expect(parseAmount(text)).toBeNaN();
  });
});

describe('validateFoodEntry', () => {
  it('saves per 100 g, trims text and keeps unknowns null', () => {
    const result = validateFoodEntry(bar, extra);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.food).toEqual({
      id: 'food-1',
      name: 'Oat bar',
      brand: 'Acme',
      barcode: null,
      serving_g: 40,
      serving_label: '1 bar (40 g)',
      data_tier: 'manual',
      nutrients_per_100g: {
        energy_kcal: 450,
        protein: 15,
        carbohydrate: 60,
        fat: 16.25,
        fiber: null,
        sodium: null,
        potassium: null,
        calcium: null,
        iron: null,
        magnesium: null,
        vitamin_c: null,
        vitamin_d: null,
      },
    });
  });

  it('keeps a typed 0 as a measured zero', () => {
    const result = validateFoodEntry(
      form({ ...bar, nutrients: { ...bar.nutrients, fiber: '0' } }),
      extra,
    );
    expect(result.ok && result.food.nutrients_per_100g.fiber).toBe(0);
  });

  it('defaults the serving label to the grams and the brand to null', () => {
    const result = validateFoodEntry(
      form({ name: 'Rice', servingGrams: '150', nutrients: { energy_kcal: '195' } }),
      extra,
    );
    expect(result.ok && result.food.serving_label).toBe('150 g');
    expect(result.ok && result.food.brand).toBeNull();
  });

  it('keeps the barcode, as the 13-digit form the server stores', () => {
    const upc = validateFoodEntry(bar, { ...extra, barcode: '012345678905' });
    expect(upc.ok && upc.food.barcode).toBe('0012345678905');
    const ean = validateFoodEntry(bar, { ...extra, barcode: '4006381333931', dataTier: 'label' });
    expect(ean.ok && ean.food.barcode).toBe('4006381333931');
    expect(ean.ok && ean.food.data_tier).toBe('label');
  });

  it('converts small units without losing precision', () => {
    const result = validateFoodEntry(
      form({ name: 'Milk', servingGrams: '240', nutrients: { vitamin_d: '2.9', iron: '0.1' } }),
      extra,
    );
    expect(result.ok && result.food.nutrients_per_100g.vitamin_d).toBe(1.208);
    expect(result.ok && result.food.nutrients_per_100g.iron).toBe(0.042);
  });

  it('needs a name and a serving in grams', () => {
    const result = validateFoodEntry(form({ nutrients: { energy_kcal: '100' } }), extra);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.name).toBeDefined();
    expect(result.errors.servingGrams).toBeDefined();
  });

  it.each([
    ['abc', 'Enter a number, like 30.'],
    ['0', 'The serving must be more than 0 g.'],
    ['6000', 'Enter a serving up to 5000 g.'],
  ])('rejects serving %j', (servingGrams, message) => {
    const result = validateFoodEntry({ ...bar, servingGrams }, extra);
    expect(!result.ok && result.errors.servingGrams).toBe(message);
  });

  it('needs at least one nutrient', () => {
    const result = validateFoodEntry(form({ name: 'Mystery', servingGrams: '50' }), extra);
    expect(!result.ok && result.errors.form).toMatch(/at least one value/);
  });

  it('rejects a nutrient that is not a number', () => {
    const result = validateFoodEntry(
      { ...bar, nutrients: { ...bar.nutrients, sodium: 'lots' } },
      extra,
    );
    expect(!result.ok && result.errors.sodium).toMatch(/Enter a number/);
  });

  it('rejects a nutrient heavier than the serving, in its own unit', () => {
    const heavy = validateFoodEntry(
      { ...bar, nutrients: { ...bar.nutrients, protein: '41' } },
      extra,
    );
    expect(!heavy.ok && heavy.errors.protein).toBe('Can’t be more than the serving (40 g).');
    // 40 000 mg is 40 g: allowed. 40 001 mg is not.
    const salty = validateFoodEntry(
      { ...bar, nutrients: { ...bar.nutrients, sodium: '40001' } },
      extra,
    );
    expect(!salty.ok && salty.errors.sodium).toBeDefined();
    const ok = validateFoodEntry({ ...bar, nutrients: { ...bar.nutrients, sodium: '400' } }, extra);
    expect(ok.ok).toBe(true);
  });

  it('rejects more than 900 kcal per 100 g', () => {
    const result = validateFoodEntry(
      { ...bar, nutrients: { ...bar.nutrients, energy_kcal: '400' } },
      extra,
    );
    expect(!result.ok && result.errors.energy_kcal).toMatch(/900 kcal per 100 g/);
    const oil = validateFoodEntry(
      form({ name: 'Olive oil', servingGrams: '14', nutrients: { energy_kcal: '120', fat: '14' } }),
      extra,
    );
    expect(oil.ok).toBe(true);
  });

  it('rejects macros that add up to more than the serving', () => {
    const result = validateFoodEntry(
      form({
        name: 'Typo',
        servingGrams: '30',
        nutrients: { protein: '20', carbohydrate: '20', fat: '5' },
      }),
      extra,
    );
    expect(!result.ok && result.errors.form).toMatch(/add up to more than the serving/);
  });

  it('allows label rounding in the macro sum', () => {
    const result = validateFoodEntry(
      form({
        name: 'Rounded',
        servingGrams: '10',
        nutrients: { protein: '4', carbohydrate: '5', fat: '2' },
      }),
      extra,
    );
    expect(result.ok).toBe(true);
  });

  it('limits the name length', () => {
    const result = validateFoodEntry({ ...bar, name: 'x'.repeat(121) }, extra);
    expect(!result.ok && result.errors.name).toBeDefined();
  });
});

describe('servingLabelFor', () => {
  it('adds the grams to a household measure', () => {
    expect(servingLabelFor('1 bar', 40)).toBe('1 bar (40 g)');
    expect(servingLabelFor('', 40)).toBe('40 g');
    expect(servingLabelFor('2 cookies (28 g)', 28)).toBe('2 cookies (28 g)');
  });
});

describe('perServingToPer100g / formatAmount', () => {
  it('scales and rounds', () => {
    expect(perServingToPer100g(3, 55)).toBe(5.455);
    expect(formatAmount(5.4545)).toBe('5.45');
    expect(formatAmount(12)).toBe('12');
  });
});

describe('valuesFromLabel', () => {
  const typed = form({
    name: 'Granola',
    brand: 'Acme',
    servingGrams: '50',
    nutrients: { energy_kcal: '999', magnesium: '40' },
  });

  it('fills the serving and every nutrient, blanking what the label did not show', () => {
    const label = parseNutritionLabel(
      'Serving size 2/3 cup (55g)\nCalories 230\nProtein 3g\nSodium 160mg 7%',
    );
    const values = valuesFromLabel(typed, label);
    expect(values.name).toBe('Granola');
    expect(values.brand).toBe('Acme');
    expect(values.servingGrams).toBe('55');
    expect(values.servingLabel).toBe('2/3 cup');
    expect(values.nutrients.energy_kcal).toBe('230');
    expect(values.nutrients.protein).toBe('3');
    expect(values.nutrients.sodium).toBe('160');
    expect(values.nutrients.magnesium).toBe('');
    expect(values.nutrients.fat).toBe('');
  });

  it('keeps the typed serving when the label has no grams', () => {
    const values = valuesFromLabel(typed, parseNutritionLabel('Calories 100'));
    expect(values.servingGrams).toBe('50');
    expect(values.nutrients.energy_kcal).toBe('100');
  });

  it('turns per-100 g columns into the serving printed in grams', () => {
    const label = parseNutritionLabel(
      'Per 100g Per serving (30g)\nEnergy 1550kJ / 370kcal\nProtein 12 g',
    );
    const values = valuesFromLabel(typed, label);
    expect(values.servingGrams).toBe('30');
    expect(values.nutrients.energy_kcal).toBe('111');
    expect(values.nutrients.protein).toBe('3.6');
  });

  it('uses a 100 g serving when a per-100 g label gives no serving', () => {
    const values = valuesFromLabel(typed, parseNutritionLabel('Per 100 g\nProtein 12 g'));
    expect(values.servingGrams).toBe('100');
    expect(values.servingLabel).toBe('');
    expect(values.nutrients.protein).toBe('12');
  });

  it('round-trips: a scanned US label validates to per-100 g amounts', () => {
    const label = parseNutritionLabel(
      'Serving size 1 bar (40g)\nCalories 180\nTotal Fat 6g 8%\nTotal Carbohydrate 24g 9%\nProtein 6g',
    );
    const result = validateFoodEntry(valuesFromLabel(form({ name: 'Bar' }), label), {
      ...extra,
      dataTier: 'label',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.food.serving_label).toBe('1 bar (40 g)');
    expect(result.food.nutrients_per_100g.energy_kcal).toBe(450);
    expect(result.food.nutrients_per_100g.fiber).toBeNull();
  });
});

describe('hasSecondaryValues', () => {
  it('is true only when a nutrient under "More nutrients" has a value', () => {
    expect(hasSecondaryValues(bar)).toBe(false);
    expect(hasSecondaryValues({ ...bar, nutrients: { ...bar.nutrients, iron: '2' } })).toBe(true);
  });
});
