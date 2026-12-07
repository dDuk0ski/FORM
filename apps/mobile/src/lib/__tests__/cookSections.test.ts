import { cookSections, cookSummary, haveLabel, matchesQuery, expiringLabel } from '@/lib/cookSections';
import type { PantryItem } from '@/types/pantry';
import type { Recipe } from '@/types/recipe';

const TODAY = '2026-12-07'; // a Monday

function recipe(id: string, name: string, foods: string[]): Recipe {
  return {
    id,
    name,
    servings: 2,
    minutes: 20,
    steps: [{ text: 'Cook it.', minutes: 10 }],
    ingredients: foods.map((food_id, i) => ({
      id: `${id}-${i}`,
      food_id,
      food_name: food_id === 'spinach' ? 'Spinach, raw' : food_id,
      grams: 100,
    })),
    staples: [],
    source_name: null,
    source_url: null,
    per_serving: { kcal: 400, protein_g: 30, carb_g: 40, fat_g: 10 },
  };
}

function item(food_id: string, grams: number, expires: string | null = null): PantryItem {
  return {
    id: `p-${food_id}`,
    user_id: 'u1',
    name: food_id === 'spinach' ? 'Spinach' : food_id,
    quantity: grams,
    unit: 'g',
    expiration_date: expires,
    category: null,
    grams,
    food_id,
  };
}

const omelet = recipe('r1', 'Omelet', ['egg', 'cheese']);
const salad = recipe('r2', 'Spinach Salad', ['spinach', 'egg', 'tomato']);
const curry = recipe('r3', 'Spinach Curry', ['spinach', 'rice', 'chickpeas', 'tomato']);
const stew = recipe('r4', 'Beef Stew', ['beef', 'carrot', 'potato']);
const toast = recipe('r5', 'Egg Toast', ['egg', 'bread']);
const ALL = [omelet, salad, curry, stew, toast];

const pantry = [
  item('egg', 500),
  item('cheese', 200),
  item('spinach', 150, '2026-12-09'), // Wednesday
  item('carrot', 300),
];

const titles = (sections: ReturnType<typeof cookSections>) =>
  sections.map((s) => [s.key, s.cards.map((c) => c.recipe.name)]);

describe('cookSections', () => {
  it('puts each recipe in the first section that fits, empty sections left out', () => {
    const sections = cookSections(ALL, pantry, { query: '', today: TODAY });
    expect(titles(sections)).toEqual([
      ['ready', ['Omelet']],
      // the salad uses the spinach, so it sorts ahead of the toast
      ['one_away', ['Spinach Salad', 'Egg Toast']],
      ['use_it_up', ['Spinach Curry']],
      ['rest', ['Beef Stew']],
    ]);
  });

  it('names the one missing ingredient on a one-away card', () => {
    const oneAway = cookSections(ALL, pantry, { query: '', today: TODAY }).find(
      (s) => s.key === 'one_away',
    )!;
    expect(oneAway.cards[1]!.missing.map((m) => m.ingredient.food_id)).toEqual(['bread']);
    expect(oneAway.cards[1]!.missing[0]!.needed).toBe(100);
  });

  it('sorts the rest by share of ingredients on hand, then by name', () => {
    const sections = cookSections([stew, recipe('r6', 'Apple Pie', ['apple', 'flour'])], [], {
      query: '',
      today: TODAY,
    });
    expect(titles(sections)).toEqual([['rest', ['Apple Pie', 'Beef Stew']]]);
    const withCarrot = cookSections([recipe('r6', 'Apple Pie', ['apple', 'flour']), stew], pantry, {
      query: '',
      today: TODAY,
    });
    expect(titles(withCarrot)).toEqual([['rest', ['Beef Stew', 'Apple Pie']]]);
  });

  it('ignores expired items and ones expiring later than three days', () => {
    const later = [item('spinach', 150, '2026-12-12')];
    const expired = [item('spinach', 150, '2026-12-05')];
    expect(cookSections([curry], later, { query: '', today: TODAY })[0]!.key).toBe('rest');
    expect(cookSections([curry], expired, { query: '', today: TODAY })[0]!.key).toBe('rest');
  });

  it('search narrows every section and also matches ingredient names', () => {
    const sections = cookSections(ALL, pantry, { query: 'spinach', today: TODAY });
    expect(titles(sections)).toEqual([
      ['one_away', ['Spinach Salad']],
      ['use_it_up', ['Spinach Curry']],
    ]);
    expect(cookSections(ALL, pantry, { query: 'zzz', today: TODAY })).toEqual([]);
    expect(matchesQuery(stew, 'CARROT')).toBe(true);
  });
});

describe('labels', () => {
  it('names the expiring item and the day', () => {
    expect(expiringLabel(item('spinach', 1, '2026-12-10'), TODAY)).toBe(
      'Uses your spinach before Thu',
    );
    expect(expiringLabel(item('spinach', 1, '2026-12-08'), TODAY)).toBe(
      'Uses your spinach by tomorrow',
    );
    expect(expiringLabel(item('spinach', 1, TODAY), TODAY)).toBe('Uses your spinach today');
  });

  it('says the ingredient count in words', () => {
    const [ready, oneAway] = cookSections([omelet, toast], pantry, { query: '', today: TODAY });
    expect(haveLabel(ready!.cards[0]!.match)).toBe('All 2 ingredients');
    expect(haveLabel(oneAway!.cards[0]!.match)).toBe('1 of 2 ingredients');
  });
});

describe('cookSummary', () => {
  it('counts ready and one-away recipes, or asks the plain question', () => {
    expect(cookSummary(cookSections(ALL, pantry, { query: '', today: TODAY }))).toBe(
      '1 ready now · 2 one away',
    );
    expect(cookSummary(cookSections([stew], [], { query: '', today: TODAY }))).toBe(
      'What can you make with what you have?',
    );
  });
});
