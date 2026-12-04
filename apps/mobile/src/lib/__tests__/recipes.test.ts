import { RecipeServiceError } from '@/api/recipes';
import { createSupabaseRecipeService, toRecipeSteps } from '@/api/recipes.supabase';
import {
  cookErrorMessage,
  matchRecipe,
  pantryPicks,
  pantryStock,
  rankRecipes,
  shortFoodName,
  useSoonItem,
} from '@/lib/recipes';
import type { PantryItem } from '@/types/pantry';
import type { Recipe } from '@/types/recipe';

const CHICKEN = 'food-chicken';
const RICE = 'food-rice';
const PINEAPPLE = 'food-pineapple';

function recipe(id: string, name: string, ingredients: [string, number][], servings = 4): Recipe {
  return {
    id,
    name,
    servings,
    minutes: 20,
    steps: [{ text: 'Cook it.', minutes: 10 }],
    ingredients: ingredients.map(([food_id, grams], i) => ({
      id: `${id}-${i}`,
      food_id,
      food_name: food_id,
      grams,
    })),
    staples: ['1 tsp salt'],
    source_name: null,
    source_url: null,
    per_serving: { kcal: 300, protein_g: 30, carb_g: 20, fat_g: 8 },
  };
}

function item(
  food_id: string | null,
  grams: number,
  expires: string | null = null,
  name = 'Item',
): PantryItem {
  return {
    id: `p-${food_id}-${grams}`,
    user_id: 'u1',
    name,
    quantity: grams,
    unit: 'g',
    expiration_date: expires,
    category: null,
    grams,
    food_id,
  };
}

const chickenRice = recipe('r1', 'Chicken Rice', [
  [CHICKEN, 400],
  [RICE, 200],
]);
const pineappleChicken = recipe('r2', 'Pineapple Chicken', [
  [CHICKEN, 400],
  [PINEAPPLE, 300],
]);

describe('pantryStock', () => {
  it('sums grams per food and skips items with no food or no grams', () => {
    const stock = pantryStock([
      item(CHICKEN, 300),
      item(CHICKEN, 200),
      item(null, 500),
      { ...item(RICE, 0), grams: null, quantity: 2, unit: 'pcs' },
    ]);
    expect(stock.get(CHICKEN)).toBe(500);
    expect(stock.has(RICE)).toBe(false);
  });
});

describe('matchRecipe', () => {
  const stock = pantryStock([item(CHICKEN, 500), item(RICE, 100)]);

  it('needs every ingredient in full for the whole recipe, like makeable_recipes', () => {
    const match = matchRecipe(chickenRice, stock);
    expect(match.haveCount).toBe(1);
    expect(match.total).toBe(2);
    expect(match.makeable).toBe(false);
  });

  it('scales grams with servings, like cook_recipe', () => {
    const match = matchRecipe(chickenRice, stock, 2);
    expect(match.ingredients.map((status) => status.needed)).toEqual([200, 100]);
    expect(match.makeable).toBe(true);
  });

  it('never counts a recipe with no ingredients as makeable', () => {
    expect(matchRecipe(recipe('r0', 'Empty', []), stock).makeable).toBe(false);
  });
});

describe('useSoonItem', () => {
  it('flags a recipe ingredient expiring within 3 days, not expired ones or later ones', () => {
    const items = [
      item(CHICKEN, 500, '2026-12-06', 'Chicken breast'),
      item(RICE, 500, '2026-12-01', 'Rice'),
    ];
    expect(useSoonItem(chickenRice, items, '2026-12-04')?.name).toBe('Chicken breast');
    expect(useSoonItem(chickenRice, items, '2026-12-02')).toBeNull();
  });
});

describe('rankRecipes', () => {
  const items = [
    item(CHICKEN, 800, '2026-12-05', 'Chicken'),
    item(PINEAPPLE, 300, null, 'Pineapple'),
  ];
  const base = { picked: [], query: '', today: '2026-12-04' };

  it('cook now keeps only what the pantry fully covers', () => {
    const cards = rankRecipes([chickenRice, pineappleChicken], items, {
      ...base,
      filter: 'cook_now',
    });
    expect(cards.map((card) => card.recipe.name)).toEqual(['Pineapple Chicken']);
  });

  it('all recipes puts makeable first, then by share of ingredients on hand', () => {
    const cards = rankRecipes([chickenRice, pineappleChicken], items, { ...base, filter: 'all' });
    expect(cards.map((card) => card.recipe.name)).toEqual(['Pineapple Chicken', 'Chicken Rice']);
    expect(cards[1]!.useSoon?.name).toBe('Chicken');
  });

  it('picked foods and search narrow the list', () => {
    const picked = rankRecipes([chickenRice, pineappleChicken], items, {
      ...base,
      filter: 'all',
      picked: [RICE],
    });
    expect(picked.map((card) => card.recipe.id)).toEqual(['r1']);
    const searched = rankRecipes([chickenRice, pineappleChicken], items, {
      ...base,
      filter: 'all',
      query: 'pine',
    });
    expect(searched.map((card) => card.recipe.id)).toEqual(['r2']);
  });

  it('offers pantry foods that some recipe uses, labelled with the pantry name', () => {
    const picks = pantryPicks([...items, item('food-unused', 100, null, 'Kale')], [chickenRice]);
    expect(picks).toEqual([{ food_id: CHICKEN, label: 'Chicken' }]);
  });
});

describe('shortFoodName', () => {
  it('turns long USDA names into list names', () => {
    expect(
      shortFoodName('Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw'),
    ).toBe('Chicken breast');
    expect(
      shortFoodName(
        "Corn, sweet, yellow, frozen, kernels cut off cob, unprepared (Includes foods for USDA's Food Distribution Program)",
      ),
    ).toBe('Frozen corn');
    expect(shortFoodName('Onion, raw')).toBe('Onion');
    expect(shortFoodName('Greek yogurt, nonfat, plain')).toBe('Greek yogurt, nonfat');
  });
});

describe('cookErrorMessage', () => {
  it('explains a short pantry without the raw food id', () => {
    const error = new RecipeServiceError(
      'cook_failed',
      'Insufficient pantry stock for food 331ddc0e. Required: 200g, available: 50g',
    );
    expect(cookErrorMessage(error)).toBe(
      'Your pantry is short on an ingredient. Update your pantry and try again.',
    );
    expect(cookErrorMessage(new Error('network'))).toBe('Could not log that recipe. Try again.');
  });
});

describe('recipe service (Supabase)', () => {
  it('reads seeded { text, minutes } steps and plain strings', () => {
    expect(
      toRecipeSteps([
        { text: 'Heat the oven.', minutes: null },
        { text: 'Bake.', minutes: 20 },
        'Serve.',
      ]),
    ).toEqual([
      { text: 'Heat the oven.', minutes: null },
      { text: 'Bake.', minutes: 20 },
      { text: 'Serve.', minutes: null },
    ]);
    expect(toRecipeSteps(null)).toEqual([]);
  });

  it('loads recipes in two requests and works out macros per serving', async () => {
    const recipeRows = [
      {
        id: 'r1',
        name: 'Chicken Rice',
        servings: 2,
        minutes: 25,
        steps: [{ text: 'Cook.', minutes: 10 }],
        source_name: 'MyPlate',
        source_url: null,
        pantry_staples: ['salt'],
        recipe_ingredients: [
          { id: 'i1', food_id: CHICKEN, grams: '200', foods: { name: 'Chicken, roasted' } },
        ],
        recipe_staples: [{ food_id: 'food-oil', grams: 10 }],
      },
    ];
    const macroRows = [
      {
        food_id: CHICKEN,
        kcal_per_100g: 165,
        protein_g_per_100g: 31,
        carb_g_per_100g: 0,
        fat_g_per_100g: 3.6,
      },
      {
        food_id: 'food-oil',
        kcal_per_100g: 884,
        protein_g_per_100g: 0,
        carb_g_per_100g: 0,
        fat_g_per_100g: 100,
      },
    ];
    const from = jest.fn((table: string) => {
      if (table === 'recipes') {
        return {
          select: () => ({ order: () => Promise.resolve({ data: recipeRows, error: null }) }),
        };
      }
      return { select: () => ({ in: () => Promise.resolve({ data: macroRows, error: null }) }) };
    });
    const service = createSupabaseRecipeService({ from, rpc: jest.fn() } as never);

    const [loaded] = await service.listRecipes();

    expect(from).toHaveBeenCalledTimes(2);
    expect(loaded).toMatchObject({
      name: 'Chicken Rice',
      steps: [{ text: 'Cook.', minutes: 10 }],
      staples: ['salt'],
      ingredients: [{ food_id: CHICKEN, food_name: 'Chicken, roasted', grams: 200 }],
      // (330 + 88.4) / 2 kcal, (62 + 0) / 2 g protein, (7.2 + 10) / 2 g fat
      per_serving: { kcal: 209.2, protein_g: 31, carb_g: 0, fat_g: 8.6 },
    });
  });

  it('passes cook_recipe errors through with their message', async () => {
    const rpc = jest.fn().mockResolvedValue({
      error: { code: 'P0001', message: 'Insufficient pantry stock for food x' },
    });
    const service = createSupabaseRecipeService({ from: jest.fn(), rpc } as never);
    await expect(
      service.cookRecipe({ recipe_id: 'r1', servings: 1, meal: 'dinner' }),
    ).rejects.toThrow('Insufficient pantry stock');
    expect(rpc).toHaveBeenCalledWith('cook_recipe', {
      p_recipe_id: 'r1',
      p_servings: 1,
      p_meal: 'dinner',
    });
  });
});
