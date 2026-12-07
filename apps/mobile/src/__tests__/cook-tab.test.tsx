import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { auth } from '@/api/auth';
import { onboarding } from '@/api/onboarding';
import { pantry } from '@/api/pantry';
import { mockRecipes } from '@/api/recipes.mock';

// The root layout only shows the tabs to a signed-in, onboarded user, so start as one.
beforeEach(() => {
  jest
    .spyOn(auth, 'getSession')
    .mockResolvedValue({ user: { id: 'u1', email: 'test@example.com' } });
  jest.spyOn(onboarding, 'isComplete').mockResolvedValue(true);
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('shows what the mock pantry can make and opens a recipe', async () => {
  await renderRouter('src/app', { initialUrl: '/cook' });

  expect(await screen.findByRole('header', { name: 'Cook' })).toBeOnTheScreen();
  // The mock pantry holds enough for these two in full, so they lead under Ready now.
  expect(await screen.findByRole('header', { name: 'Ready now' })).toBeOnTheScreen();
  expect(await screen.findByText('Pineapple Chicken')).toBeOnTheScreen();
  expect(screen.getByText('One Pan Potatoes & Chicken')).toBeOnTheScreen();
  expect(screen.getAllByText(/^All \d+ ingredients$/).length).toBeGreaterThanOrEqual(2);
  // Search reaches every recipe, whichever section it sits in.
  await fireEvent.changeText(screen.getByLabelText('Search recipes'), 'meatloaf');
  expect(await screen.findByText('Turkey Meatloaf')).toBeOnTheScreen();
  expect(screen.queryByText('Pineapple Chicken')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Search recipes'), '');

  await fireEvent.press(screen.getByRole('button', { name: /^Pineapple Chicken,/ }));
  expect(await screen.findByRole('header', { name: 'Pineapple Chicken' })).toBeOnTheScreen();
  expect(screen.getByText(/^(\d+) of \1 in pantry$/)).toBeOnTheScreen();
  expect(screen.getByText(/^Start cooking · \d+ servings?$/)).toBeOnTheScreen();
  expect(screen.getByText('Chicken breast')).toBeOnTheScreen();
});

it('mock cooking uses the whole batch, keeps leftovers and records history', async () => {
  // renderRouter switches to fake timers; the mock services wait on real ones.
  jest.useRealTimers();
  const pineappleChicken = 'a08e5851-f51c-5253-8fca-1134a67b24b2';
  const before = await pantry.list();
  const pineapple = before.find((item) => item.name === 'Pineapple')!;

  // A full batch of 5 uses all 567 g of pineapple; 1 eaten now, 4 left over.
  await mockRecipes.cookRecipe({
    recipe_id: pineappleChicken,
    servings_made: 5,
    servings_eaten: 1,
  });
  let items = await pantry.list();
  expect(items.find((item) => item.id === pineapple.id)!.grams).toBeCloseTo(pineapple.grams! - 567);
  const leftovers = items.find((item) => item.name === 'Pineapple Chicken (leftovers)')!;
  expect(leftovers).toMatchObject({ quantity: 4, unit: 'pcs', category: 'leftovers' });
  expect(leftovers.recipe_log_id).toBeTruthy();

  await mockRecipes.eatLeftovers({ pantry_item_id: leftovers.id, servings: 1 });
  items = await pantry.list();
  expect(items.find((item) => item.id === leftovers.id)!.quantity).toBe(3);
  const [log] = await mockRecipes.listRecipeLogs();
  expect(log).toMatchObject({
    recipe_name: 'Pineapple Chicken',
    servings_made: 5,
    servings_eaten: 2,
  });

  // Not enough chicken left for a second batch: nothing changes.
  await expect(
    mockRecipes.cookRecipe({ recipe_id: pineappleChicken, servings_made: 5, servings_eaten: 1 }),
  ).rejects.toThrow('Insufficient pantry stock');
  expect(await mockRecipes.listRecipeLogs()).toHaveLength(1);
});
