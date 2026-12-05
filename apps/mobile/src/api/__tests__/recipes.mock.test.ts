import { pantry } from '@/api/pantry';
import { mockRecipes } from '@/api/recipes.mock';

// Pineapple Chicken: the mock pantry covers a full batch of 5.
const pineappleChicken = 'a08e5851-f51c-5253-8fca-1134a67b24b2';

const snapshot = async () =>
  (await pantry.list())
    .map(({ name, grams, quantity, unit, expiration_date }) => ({
      name,
      grams,
      quantity,
      unit,
      expiration_date,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

it('undo puts the pantry back as it was and drops the cook', async () => {
  const before = await snapshot();
  const logId = await mockRecipes.cookRecipe({
    recipe_id: pineappleChicken,
    servings_made: 5,
    servings_eaten: 1,
  });
  expect(await snapshot()).not.toEqual(before);

  await mockRecipes.undoCook(logId);

  expect(await snapshot()).toEqual(before);
  expect(await mockRecipes.listRecipeLogs()).toEqual([]);
  await expect(mockRecipes.undoCook(logId)).rejects.toThrow('Cooking log not found');
});

it('will not undo once leftovers have been eaten', async () => {
  const logId = await mockRecipes.cookRecipe({
    recipe_id: pineappleChicken,
    servings_made: 5,
    servings_eaten: 1,
  });
  const leftovers = (await pantry.list()).find((item) => item.recipe_log_id === logId)!;
  await mockRecipes.eatLeftovers({ pantry_item_id: leftovers.id, servings: 1 });

  await expect(mockRecipes.undoCook(logId)).rejects.toThrow('Leftovers already eaten');
});
