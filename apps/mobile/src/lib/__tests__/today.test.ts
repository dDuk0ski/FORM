import { briefChips, eatenFraction, expiresIn, flagSentence, quickRecipes } from '@/lib/today';
import { recipesFixture } from '@/mocks/recipes';
import type { PantryItem } from '@/types/pantry';

const item = (
  id: string,
  name: string,
  expiration_date: string | null,
  extra: Partial<PantryItem> = {},
): PantryItem => ({
  id,
  user_id: 'u1',
  name,
  quantity: 1,
  unit: 'pcs',
  expiration_date,
  category: null,
  ...extra,
});

describe('briefChips', () => {
  const today = '2026-12-04';

  it('names the item that expires first and the lowest nutrient', () => {
    const chips = briefChips(
      [
        item('a', 'Spinach', '2026-12-06'),
        item('b', 'Chicken', '2026-12-05'),
        item('c', 'Old milk', '2026-12-01'),
      ],
      [
        { nutrient: 'iron', pct_of_rda_7d: 60, confidence: 1 },
        { nutrient: 'vitamin_d', pct_of_rda_7d: 20, confidence: 0.8 },
      ],
      today,
    );
    expect(chips.map((chip) => chip.label)).toEqual(['Chicken expires tomorrow', 'Low Vitamin D']);
  });

  it('leaves out items more than two days away or used up', () => {
    const chips = briefChips(
      [item('a', 'Rice', '2026-12-10'), item('b', 'Eggs', '2026-12-04', { quantity: 0 })],
      [],
      today,
    );
    expect(chips).toEqual([]);
  });
});

it('words expiry and flags', () => {
  expect(expiresIn(0)).toBe('today');
  expect(expiresIn(2)).toBe('in 2 days');
  expect(flagSentence({ nutrient: 'magnesium', pct_of_rda_7d: 55, confidence: 1 })).toBe(
    'Magnesium has averaged 55% of its daily value this week.',
  );
});

describe('quickRecipes', () => {
  // Enough of everything for any seeded recipe.
  const stocked = recipesFixture.flatMap((recipe) =>
    recipe.ingredients.map((ingredient, index) =>
      item(`${recipe.id}-${index}`, ingredient.food_name, null, {
        food_id: ingredient.food_id,
        grams: 10_000,
      }),
    ),
  );

  it('keeps makeable recipes whose serving fits, highest protein first', () => {
    const picks = quickRecipes(recipesFixture, stocked, 700);
    expect(picks.length).toBeGreaterThan(0);
    expect(picks.length).toBeLessThanOrEqual(3);
    for (const pick of picks) expect(pick.kcal).toBeLessThanOrEqual(700);
    const proteins = picks.map((pick) => pick.proteinG);
    expect([...proteins].sort((a, b) => b - a)).toEqual(proteins);
  });

  it('returns nothing with an empty pantry or no calories left', () => {
    expect(quickRecipes(recipesFixture, [], 700)).toEqual([]);
    expect(quickRecipes(recipesFixture, stocked, 0)).toEqual([]);
  });
});

it('eatenFraction', () => {
  expect(eatenFraction(1200, 2400)).toBe(0.5);
  expect(eatenFraction(10, 0)).toBeNull();
});
