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
  // The mock pantry holds enough for these two in full.
  expect(await screen.findByText('Pineapple Chicken')).toBeOnTheScreen();
  expect(screen.getByText('One Pan Potatoes & Chicken')).toBeOnTheScreen();
  expect(screen.queryByText('Turkey Meatloaf')).toBeNull();

  await fireEvent.press(screen.getByRole('radio', { name: 'All recipes' }));
  expect(await screen.findByText('Turkey Meatloaf')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: /^Pineapple Chicken,/ }));
  expect(await screen.findByRole('header', { name: 'Pineapple Chicken' })).toBeOnTheScreen();
  expect(screen.getByText('You have everything for this.')).toBeOnTheScreen();
  expect(screen.getByText('Chicken breast')).toBeOnTheScreen();
});

it('mock cooking takes the scaled grams out of the pantry and refuses when short', async () => {
  // renderRouter switches to fake timers; the mock services wait on real ones.
  jest.useRealTimers();
  const before = await pantry.list();
  const pineapple = before.find((item) => item.name === 'Pineapple')!;

  // Pineapple Chicken makes 5 from 567 g pineapple, so one serving uses 113.4 g.
  await mockRecipes.cookRecipe({ recipe_id: 'a08e5851-f51c-5253-8fca-1134a67b24b2', servings: 1 });
  const after = await pantry.list();
  expect(after.find((item) => item.id === pineapple.id)!.grams).toBeCloseTo(
    pineapple.grams! - 113.4,
  );

  await expect(
    mockRecipes.cookRecipe({ recipe_id: 'a08e5851-f51c-5253-8fca-1134a67b24b2', servings: 5 }),
  ).rejects.toThrow('Insufficient pantry stock');
});
