import { fitsYourDay, recipeVisual, rotate } from '@/lib/quickRecipe';
import { historyRows } from '@/lib/recipeHistory';
import { recipesFixture } from '@/mocks/recipes';
import type { PantryItem } from '@/types/pantry';
import type { RecipeLog } from '@/types/recipe';

const remaining = { kcal: 1000, protein_g: 45, carb_g: 100, fat_g: 30 };

describe('fitsYourDay', () => {
  it('says what is left after eating', () => {
    expect(fitsYourDay(580, 42, remaining)).toBe(
      'Fits your day · leaves 420 kcal and 3 g protein to go',
    );
  });

  it('says when protein is covered', () => {
    expect(fitsYourDay(580, 50, remaining)).toBe(
      'Fits your day · leaves 420 kcal, protein covered',
    );
  });

  it('says when it goes over the calories', () => {
    expect(fitsYourDay(1_250, 50, remaining)).toBe("Goes 250 kcal over today's target");
  });
});

describe('recipeVisual', () => {
  it('picks the icon from the name, the main protein before fruit', () => {
    expect(recipeVisual({ id: 'a', name: 'Pineapple Chicken' }).icon).toBe('flame.fill');
    expect(recipeVisual({ id: 'a', name: 'Banana protein smoothie' }).icon).toBe(
      'cup.and.saucer.fill',
    );
    expect(recipeVisual({ id: 'a', name: 'Lentil bake' }).icon).toBe('fork.knife');
  });

  it('keeps the same color for the same recipe', () => {
    expect(recipeVisual({ id: 'r1', name: 'x' }).tone).toBe(
      recipeVisual({ id: 'r1', name: 'y' }).tone,
    );
  });
});

describe('rotate', () => {
  it('wraps round', () => {
    expect(rotate([1, 2, 3], 1)).toEqual([2, 3, 1]);
    expect(rotate([1, 2, 3], 4)).toEqual([2, 3, 1]);
    expect(rotate([], 2)).toEqual([]);
  });
});

describe('historyRows', () => {
  const [first, second] = recipesFixture;
  const log = (id: string, recipe_id: string): RecipeLog => ({
    id,
    recipe_id,
    recipe_name: '',
    cooked_at: '2026-12-04T18:00:00Z',
    servings_made: 2,
    servings_eaten: 1,
  });
  // Enough of every ingredient of the second recipe, nothing for the first.
  const pantry: PantryItem[] = second!.ingredients.map((ingredient, index) => ({
    id: `p${index}`,
    user_id: 'u1',
    name: ingredient.food_name,
    quantity: 1,
    unit: 'g',
    expiration_date: null,
    category: null,
    grams: ingredient.grams * 10,
    food_id: ingredient.food_id,
  }));

  it('lists each recipe once, what the pantry covers first, and counts cooks', () => {
    const rows = historyRows(
      [log('l3', first!.id), log('l2', second!.id), log('l1', first!.id)],
      recipesFixture,
      pantry,
    );
    expect(rows.map((row) => [row.recipe.id, row.cooks, row.makeable])).toEqual([
      [second!.id, 1, true],
      [first!.id, 2, false],
    ]);
    expect(rows[1]!.missing).toBeGreaterThan(0);
  });

  it('skips logs of recipes it does not know', () => {
    expect(historyRows([log('l1', 'gone')], recipesFixture, pantry)).toEqual([]);
  });
});
