import type { ShoppingItem } from '../shoppingList';
import {
  addScan,
  defaultExpiry,
  foodToPantryInput,
  guessCategory,
  isInPantry,
  matchShoppingItem,
  parsePantryGrams,
  removeRow,
  restOfPackage,
  rowProblem,
  rowToPantryInput,
  setRowCategory,
  updateRow,
} from '../pantryScan';
import type { PantryItem } from '@/types/pantry';

const TODAY = '2026-12-06';
const milk = { id: 'f-milk', name: 'Whole milk', package_g: 1000 };
const pasta = { id: 'f-pasta', name: 'Spaghetti pasta', package_g: 500 };

function pantryItem(patch: Partial<PantryItem>): PantryItem {
  return {
    id: 'p1',
    user_id: 'u1',
    name: 'Milk',
    quantity: 500,
    unit: 'g',
    grams: 500,
    food_id: 'f-milk',
    expiration_date: null,
    category: 'dairy',
    ...patch,
  };
}

function shoppingItem(patch: Partial<ShoppingItem>): ShoppingItem {
  return {
    id: 's1',
    name: 'Milk',
    food_id: null,
    grams: null,
    recipe_name: null,
    checked: false,
    added_at: '2026-12-01T00:00:00Z',
    ...patch,
  };
}

describe('restOfPackage', () => {
  it('is the package minus the portion', () => {
    expect(restOfPackage(400, 15)).toBe(385);
    expect(restOfPackage(330, 27.55)).toBe(302.5);
  });

  it('is 0 when the portion is the whole package or more', () => {
    expect(restOfPackage(100, 100)).toBe(0);
    expect(restOfPackage(100, 250)).toBe(0);
  });

  it('is null when the package size is unknown, so the app asks', () => {
    expect(restOfPackage(null, 15)).toBeNull();
    expect(restOfPackage(undefined, 15)).toBeNull();
    expect(restOfPackage(0, 15)).toBeNull();
    expect(restOfPackage(Number.NaN, 15)).toBeNull();
  });
});

describe('isInPantry', () => {
  it('is true only for a row of that food with something left', () => {
    expect(isInPantry([pantryItem({})], 'f-milk')).toBe(true);
    expect(isInPantry([pantryItem({ grams: 0, quantity: 0 })], 'f-milk')).toBe(false);
    expect(isInPantry([pantryItem({ food_id: 'other' })], 'f-milk')).toBe(false);
    expect(isInPantry([pantryItem({ grams: null, unit: 'pcs', quantity: 2 })], 'f-milk')).toBe(true);
  });
});

describe('expiry defaults', () => {
  it('gives dairy a week, produce 5 days, meat 3, staples none', () => {
    expect(defaultExpiry('dairy', TODAY)).toBe('2026-12-13');
    expect(defaultExpiry('produce', TODAY)).toBe('2026-12-11');
    expect(defaultExpiry('protein', TODAY)).toBe('2026-12-09');
    expect(defaultExpiry('other', TODAY)).toBeNull();
  });

  it('crosses month and year ends', () => {
    expect(defaultExpiry('dairy', '2026-12-28')).toBe('2027-01-04');
  });

  it('guesses a category from the product name', () => {
    expect(guessCategory('Greek Yogurt, plain')).toBe('dairy');
    expect(guessCategory('Chicken breast fillets')).toBe('protein');
    expect(guessCategory('Bananas')).toBe('produce');
    expect(guessCategory('Wholemeal bread')).toBe('bakery');
    expect(guessCategory('Smooth peanut butter')).toBe('other');
    expect(guessCategory('Basmati rice')).toBe('other');
    expect(guessCategory('Hazelnut spread')).toBe('other');
    expect(guessCategory('Something new')).toBe('other');
  });

  it('matches whole words only', () => {
    // "ham" inside "graham", "oil" inside "boiled"
    expect(guessCategory('Graham crackers')).toBe('other');
    expect(guessCategory('Boiled eggs')).toBe('other');
  });
});

describe('grocery scan list', () => {
  it('puts a new scan on top with its package size, category and expiry', () => {
    const rows = addScan(addScan([], { barcode: '1', food: pasta }, TODAY), { barcode: '2', food: milk }, TODAY);
    expect(rows.map((row) => row.barcode)).toEqual(['2', '1']);
    expect(rows[0]).toMatchObject({
      food_id: 'f-milk',
      name: 'Whole milk',
      package_g: 1000,
      grams: 1000,
      count: 1,
      category: 'dairy',
      expiration_date: '2026-12-13',
    });
    expect(rows[1]).toMatchObject({ category: 'other', expiration_date: null, grams: 500 });
  });

  it('counts the same barcode again as another package', () => {
    let rows = addScan([], { barcode: '1', food: pasta }, TODAY);
    rows = addScan(rows, { barcode: '1', food: pasta }, TODAY);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ count: 2, grams: 1000 });
  });

  it('leaves the amount empty when the package size is unknown', () => {
    const rows = addScan([], { barcode: '1', food: { id: 'f', name: 'Mystery jar', package_g: null } }, TODAY);
    expect(rows[0]!.grams).toBeNull();
    expect(addScan(rows, { barcode: '1', food: null }, TODAY)[0]).toMatchObject({ count: 2, grams: null });
  });

  it('keeps an unknown barcode as a row with an empty name', () => {
    const [row] = addScan([], { barcode: '2000000000992', food: null }, TODAY);
    expect(row).toMatchObject({ barcode: '2000000000992', food_id: null, name: '', category: 'other' });
    expect(rowProblem(row!)).toBe('Add a name');
    expect(rowProblem({ ...row!, name: 'Local honey' })).toBeNull();
  });

  it('edits, recategorises and removes rows', () => {
    let rows = addScan([], { barcode: '1', food: pasta }, TODAY);
    rows = updateRow(rows, '1', { grams: 250 });
    expect(rows[0]!.grams).toBe(250);
    expect(rowProblem({ ...rows[0]!, grams: 0 })).toBe('Enter grams from 0.1 to 9999');
    expect(rowProblem({ ...rows[0]!, grams: 12000 })).toBe('Enter grams from 0.1 to 9999');
    rows = setRowCategory(rows, '1', 'produce', TODAY);
    expect(rows[0]).toMatchObject({ category: 'produce', expiration_date: '2026-12-11' });
    expect(removeRow(rows, '1')).toEqual([]);
  });

  it('turns rows into pantry items: grams when known, else a count', () => {
    const [known] = addScan([], { barcode: '1', food: milk }, TODAY);
    expect(rowToPantryInput(known!)).toEqual({
      name: 'Whole milk',
      food_id: 'f-milk',
      quantity: 1000,
      unit: 'g',
      grams: 1000,
      category: 'dairy',
      expiration_date: '2026-12-13',
    });
    const unknown = { ...addScan([], { barcode: '9', food: null }, TODAY)[0]!, name: ' Honey ', count: 2 };
    expect(rowToPantryInput(unknown)).toMatchObject({ name: 'Honey', food_id: null, quantity: 2, unit: 'pcs', grams: null });
  });
});

describe('matchShoppingItem', () => {
  it('prefers the same food, then the same free-text name, unchecked only', () => {
    const byFood = shoppingItem({ id: 'a', name: 'Milk 2%', food_id: 'f-milk' });
    const byName = shoppingItem({ id: 'b', name: ' whole MILK ' });
    expect(matchShoppingItem([byName, byFood], milk)?.id).toBe('a');
    expect(matchShoppingItem([byName], milk)?.id).toBe('b');
    expect(matchShoppingItem([{ ...byFood, checked: true }], milk)).toBeNull();
    expect(matchShoppingItem([shoppingItem({ food_id: 'f-other', name: 'Whole milk' })], milk)).toBeNull();
  });
});

describe('foodToPantryInput', () => {
  it('is one package of the food with the default expiry', () => {
    expect(foodToPantryInput(milk, 385, TODAY)).toEqual({
      name: 'Whole milk',
      food_id: 'f-milk',
      quantity: 385,
      unit: 'g',
      grams: 385,
      category: 'dairy',
      expiration_date: '2026-12-13',
    });
  });
});

describe('parsePantryGrams', () => {
  it('takes a positive amount up to the pantry limit', () => {
    expect(parsePantryGrams('385')).toBe(385);
    expect(parsePantryGrams(' 12,55 ')).toBe(12.6);
    expect(parsePantryGrams('9999')).toBe(9999);
  });

  it('rejects empty, zero, too much and text', () => {
    for (const text of ['', '0', '10000', 'abc', '-5', '1e3']) {
      expect(parsePantryGrams(text)).toBeNull();
    }
  });
});
