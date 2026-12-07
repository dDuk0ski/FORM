import {
  countReadValues,
  normalizeLabelLine,
  parseNutritionLabel,
  splitSegments,
} from '../nutritionLabel';

// A US label as Vision returns it: one visual row per line, name and amount joined.
const US_LABEL = `Nutrition Facts
8 servings per container
Serving size 2/3 cup (55g)
Amount per serving
Calories 230
% Daily Value*
Total Fat 8g 10%
Saturated Fat 1g 5%
Trans Fat 0g
Cholesterol 0mg 0%
Sodium 160mg 7%
Total Carbohydrate 37g 13%
Dietary Fiber 4g 14%
Total Sugars 12g
Includes 10g Added Sugars 20%
Protein 3g
Vitamin D 2mcg 10%
Calcium 260mg 20%
Iron 8mg 45%
Potassium 240mg 6%
* The % Daily Value (DV) tells you how much a nutrient in a serving of food contributes to a daily diet. 2,000 calories a day is used for general nutrition advice.`;

describe('parseNutritionLabel: US label', () => {
  const label = parseNutritionLabel(US_LABEL);

  it('reads the serving size in grams and the household measure', () => {
    expect(label.servingGrams).toBe(55);
    expect(label.servingLabel).toBe('2/3 cup');
    expect(label.basis).toBe('serving');
  });

  it('reads every printed amount in the app units', () => {
    expect(label.values).toEqual({
      energy_kcal: 230,
      protein: 3,
      carbohydrate: 37,
      fat: 8,
      fiber: 4,
      sodium: 160,
      potassium: 240,
      calcium: 260,
      iron: 8,
      vitamin_d: 2,
    });
  });

  it('leaves out what is not printed (magnesium, vitamin C), never 0', () => {
    expect(label.values).not.toHaveProperty('magnesium');
    expect(label.values).not.toHaveProperty('vitamin_c');
    expect(countReadValues(label)).toBe(10);
  });

  it('does not read saturated or trans fat as total fat, nor the footnote calories', () => {
    const parsed = parseNutritionLabel('Saturated Fat 1g 5%\nTrans Fat 0g\nTotal Fat 8g 10%');
    expect(parsed.values.fat).toBe(8);
    const footnote = parseNutritionLabel('2,000 calories a day is used for general advice');
    expect(footnote.values).toEqual({});
  });
});

describe('parseNutritionLabel: % Daily Value', () => {
  it('ignores lines that only give a %DV', () => {
    const parsed = parseNutritionLabel('Vitamin C 2%\nIron 6%\nProtein 5g');
    expect(parsed.values).toEqual({ protein: 5 });
  });

  it('takes the amount, not the %, whichever comes first', () => {
    expect(parseNutritionLabel('Sodium 7% 160mg').values.sodium).toBe(160);
    expect(parseNutritionLabel('Calcium 20% 260 mg').values.calcium).toBe(260);
  });

  it('ignores the % Daily Value header', () => {
    expect(parseNutritionLabel('% Daily Value*').values).toEqual({});
  });
});

describe('parseNutritionLabel: rows with several nutrients', () => {
  it('splits a tabular row after each %', () => {
    const parsed = parseNutritionLabel('Vitamin D 2mcg 10% Calcium 260mg 20% Iron 8mg 45%');
    expect(parsed.values).toEqual({ calcium: 260, iron: 8, vitamin_d: 2 });
  });

  it('splits at bullets', () => {
    const parsed = parseNutritionLabel('Vitamin D 0mcg 0% • Potassium 90mg 2% • Magnesium 30mg');
    expect(parsed.values).toEqual({ potassium: 90, magnesium: 30, vitamin_d: 0 });
  });

  it('reads side-by-side columns', () => {
    const parsed = parseNutritionLabel('Total Fat 5g 7% Total Carbohydrate 22g 8%');
    expect(parsed.values).toEqual({ carbohydrate: 22, fat: 5 });
  });

  it('reads "Amount per serving Calories 230" on one row', () => {
    const parsed = parseNutritionLabel('Amount per serving Calories 230');
    expect(parsed.values.energy_kcal).toBe(230);
    expect(parsed.servingGrams).toBeNull();
    expect(parsed.servingLabel).toBeNull();
  });
});

describe('parseNutritionLabel: serving size', () => {
  it.each([
    ['Serving size 2/3 cup (55g)', 55, '2/3 cup'],
    ['Serving Size: 1 bar (40 g)', 40, '1 bar'],
    ['Serving size 30g', 30, null],
    ['Serving size 1 cup (240mL)', null, '1 cup'],
    ['Serv. Size 2 cookies (28g)', 28, '2 cookies'],
    ['8 servings per container Serving size 1 slice (32g)', 32, '1 slice'],
  ])('%s', (line, grams, measure) => {
    const parsed = parseNutritionLabel(line);
    expect(parsed.servingGrams).toBe(grams);
    expect(parsed.servingLabel).toBe(measure);
  });

  it('does not take "servings per container" as the serving', () => {
    const parsed = parseNutritionLabel('About 8 servings per container');
    expect(parsed.servingGrams).toBeNull();
    expect(parsed.servingLabel).toBeNull();
  });

  it('keeps the first serving size it sees', () => {
    const parsed = parseNutritionLabel('Serving size 1 bar (40g)\nServing size 2 bars (80g)');
    expect(parsed.servingGrams).toBe(40);
  });
});

describe('parseNutritionLabel: units and OCR slips', () => {
  it('reads "Og" and "O g" as 0 g', () => {
    const parsed = parseNutritionLabel('Total Fat Og 0%\nProtein O g');
    expect(parsed.values).toEqual({ protein: 0, fat: 0 });
  });

  it('keeps 0 as a measured zero', () => {
    expect(parseNutritionLabel('Trans Fat 0g\nTotal Fat 0g').values.fat).toBe(0);
  });

  it('reads decimals with a point or a comma', () => {
    expect(parseNutritionLabel('Protein 2.5g').values.protein).toBe(2.5);
    expect(parseNutritionLabel('Fat 5,2 g').values.fat).toBe(5.2);
  });

  it('reads thousands separators', () => {
    expect(parseNutritionLabel('Sodium 1,200mg 52%').values.sodium).toBe(1200);
  });

  it('converts units to the app units', () => {
    const parsed = parseNutritionLabel(
      'Sodium 0.16g\nPotassium 0.5 g\nIron 800mcg\nVitamin D 400 IU\nVitamin C 2 mg',
    );
    expect(parsed.values).toEqual({
      sodium: 160,
      potassium: 500,
      iron: 0.8,
      vitamin_c: 2,
      vitamin_d: 10,
    });
  });

  it('reads µg and ug for vitamin D', () => {
    expect(parseNutritionLabel('Vitamin D 5µg').values.vitamin_d).toBe(5);
    expect(parseNutritionLabel('Vitamin D3 5 ug').values.vitamin_d).toBe(5);
  });

  it('reads "<1g" as the printed number', () => {
    expect(parseNutritionLabel('Dietary Fiber <1g 2%').values.fiber).toBe(1);
  });

  it('accepts grams with the unit dropped for macros, not for minerals', () => {
    const parsed = parseNutritionLabel('Protein 12\nSodium 160');
    expect(parsed.values).toEqual({ protein: 12 });
  });

  it('reads short names', () => {
    const parsed = parseNutritionLabel('Total Carb. 37g 13%\nVit. C 4mg\nFibre 3 g');
    expect(parsed.values).toEqual({ carbohydrate: 37, fiber: 3, vitamin_c: 4 });
  });

  it('does not read sugars, cholesterol or calories from fat', () => {
    const parsed = parseNutritionLabel(
      'Calories from Fat 45\nTotal Sugars 12g\nCholesterol 5mg\nPolyunsaturated Fat 2g',
    );
    expect(parsed.values).toEqual({});
  });
});

describe('parseNutritionLabel: EU label', () => {
  const EU_LABEL = `Nutrition information
Per 100g Per serving (30g)
Energy 1550kJ / 370kcal 465kJ / 111kcal
Fat 5,0 g 1,5 g
of which saturates 1,0 g 0,3 g
Carbohydrate 60 g 18 g
of which sugars 20 g 6,0 g
Fibre 8,0 g 2,4 g
Protein 12 g 3,6 g
Salt 0,50 g 0,15 g`;

  it('marks the first column as per 100 g and reads it', () => {
    const parsed = parseNutritionLabel(EU_LABEL);
    expect(parsed.basis).toBe('100g');
    expect(parsed.servingGrams).toBe(30);
    expect(parsed.values).toEqual({
      energy_kcal: 370,
      protein: 12,
      carbohydrate: 60,
      fat: 5,
      fiber: 8,
      sodium: 200,
    });
  });

  it('converts kJ to kcal when kcal is not printed', () => {
    expect(parseNutritionLabel('Energy 1046 kJ').values.energy_kcal).toBe(250);
  });

  it('prefers a sodium line over salt', () => {
    expect(parseNutritionLabel('Salt 1.2 g\nSodium 400mg').values.sodium).toBe(400);
  });

  it('is per serving when the serving column comes first', () => {
    expect(parseNutritionLabel('Per serving (30g) Per 100g').basis).toBe('serving');
  });
});

describe('parseNutritionLabel: nothing usable', () => {
  it.each(['', 'Ingredients: oats, sugar, salt.', 'Best before 12/2027'])('%j', (text) => {
    const parsed = parseNutritionLabel(text);
    expect(parsed.values).toEqual({});
    expect(countReadValues(parsed)).toBe(0);
  });

  it('does not read "salt" in an ingredient list as a salt amount', () => {
    expect(parseNutritionLabel('Ingredients: wheat, salt, yeast').values).toEqual({});
  });
});

describe('helpers', () => {
  it('normalizeLabelLine', () => {
    expect(normalizeLabelLine('  Total   Fat  Og ')).toBe('total fat 0g');
    expect(normalizeLabelLine('Sodium 1,200mg')).toBe('sodium 1200mg');
    expect(normalizeLabelLine('Fat 5,2 g')).toBe('fat 5.2 g');
  });

  it('splitSegments', () => {
    expect(splitSegments('iron 8mg 45% potassium 240mg 6%')).toEqual([
      'iron 8mg 45%',
      'potassium 240mg 6%',
    ]);
  });
});
