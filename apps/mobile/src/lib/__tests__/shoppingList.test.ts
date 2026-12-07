import {
  addItem,
  clearChecked,
  isOnList,
  removeItem,
  setChecked,
  sortForDisplay,
  toPantryInput,
  toggleFood,
  type ShoppingItem,
} from '../shoppingList';

const NOW = '2026-12-06T12:00:00Z';
const rice = { name: 'Rice', food_id: 'f-rice', grams: 200, recipe_name: 'Chili' };

describe('shopping list', () => {
  it('adds a missing ingredient once and keeps the larger amount', () => {
    let list = addItem([], rice, NOW);
    list = addItem(list, { ...rice, grams: 300 }, NOW);
    list = addItem(list, { ...rice, grams: 100 }, NOW);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ food_id: 'f-rice', grams: 300, checked: false });
  });

  it('toggles a food on and off, the recipe screen plus and bag', () => {
    const on = toggleFood([], rice, NOW);
    expect(isOnList(on, 'f-rice')).toBe(true);
    const off = toggleFood(on, rice, NOW);
    expect(isOnList(off, 'f-rice')).toBe(false);
    expect(off).toHaveLength(0);
  });

  it('a bought food is not "on the list", so the recipe shows the plus again', () => {
    const list = addItem([], rice, NOW);
    const bought = setChecked(list, list[0]!.id, true);
    expect(isOnList(bought, 'f-rice')).toBe(false);
    expect(toggleFood(bought, rice, NOW)).toHaveLength(2);
  });

  it('free-text items skip blanks and case-insensitive duplicates', () => {
    let list = addItem([], { name: '  ' }, NOW);
    expect(list).toHaveLength(0);
    list = addItem(list, { name: 'Paper towels' }, NOW);
    list = addItem(list, { name: 'paper towels ' }, NOW);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ food_id: null, grams: null });
  });

  it('sorts bought items to the bottom, removes and clears', () => {
    let list: ShoppingItem[] = addItem(addItem([], { name: 'Eggs' }, NOW), { name: 'Milk' }, NOW);
    list = setChecked(list, list[0]!.id, true);
    expect(sortForDisplay(list).map((i) => i.name)).toEqual(['Milk', 'Eggs']);
    expect(clearChecked(list).map((i) => i.name)).toEqual(['Milk']);
    expect(removeItem(list, list[1]!.id).map((i) => i.name)).toEqual(['Eggs']);
  });

  it('turns a bought item into a pantry row in grams', () => {
    const [item] = addItem([], rice, NOW);
    expect(toPantryInput(item!)).toEqual({
      name: 'Rice',
      quantity: 200,
      unit: 'g',
      grams: 200,
      food_id: 'f-rice',
      expiration_date: null,
      category: null,
    });
    const [towels] = addItem([], { name: 'Towels' }, NOW);
    expect(toPantryInput(towels!)).toMatchObject({ quantity: 1, unit: 'pcs', grams: null });
  });
});
