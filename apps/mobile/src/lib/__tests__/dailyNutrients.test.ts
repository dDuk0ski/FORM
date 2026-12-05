import { formatNutrientAmount, nutrientCaption, sumDailyNutrients } from '@/lib/dailyNutrients';

const refs = [
  { code: 'fiber', name: 'Fiber', unit: 'g', rda: '28', upper_limit: null },
  { code: 'sodium', name: 'Sodium', unit: 'mg', rda: null, upper_limit: 2300 },
];

describe('sumDailyNutrients', () => {
  const totals = sumDailyNutrients(
    [
      { code: 'fiber', amount: 4.4 },
      { code: 'fiber', amount: '3.6' },
      { code: 'fiber', amount: null },
      { code: 'sodium', amount: 1150 },
    ],
    refs,
  );

  it('sums known values, counts unknown ones, and keeps the app order', () => {
    expect(totals.map((n) => n.code)).toEqual([
      'fiber',
      'sodium',
      'potassium',
      'calcium',
      'iron',
      'magnesium',
      'vitamin_c',
      'vitamin_d',
    ]);
    expect(totals[0]).toMatchObject({ amount: 8, unknown: 1, daily_value: 28 });
    expect(totals[2]).toMatchObject({ amount: null, unknown: 0 });
  });

  it('captions against the daily value, or the limit for sodium', () => {
    expect(nutrientCaption(totals[0]!)).toBe('29% of daily value');
    expect(nutrientCaption(totals[1]!)).toBe('50% of limit');
    expect(nutrientCaption(totals[2]!)).toBeNull();
  });
});

it('formats amounts', () => {
  expect(formatNutrientAmount(201.46, 'mg')).toBe('201 mg');
  expect(formatNutrientAmount(4.44, 'g')).toBe('4.4 g');
  expect(formatNutrientAmount(null, 'µg')).toBe('– µg');
});
