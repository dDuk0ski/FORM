import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { auth } from '@/api/auth';
import { onboarding } from '@/api/onboarding';
import { pantry } from '@/api/pantry';

beforeEach(() => {
  jest
    .spyOn(auth, 'getSession')
    .mockResolvedValue({ user: { id: 'u1', email: 'test@example.com' } });
  jest.spyOn(onboarding, 'isComplete').mockResolvedValue(true);
});

it('opens the Quick Recipe sheet from Today and picks another recipe', async () => {
  await renderRouter('src/app');

  // The mock pantry covers two recipes that fit the 612 kcal left; highest protein first.
  expect(await screen.findByText(/612 kcal and 48 g protein left today/)).toBeOnTheScreen();
  const card = await screen.findByRole('button', { name: /^Pineapple Chicken, 33 minutes/ });
  await fireEvent.press(card);

  expect(await screen.findByRole('header', { name: 'Quick Recipe' })).toBeOnTheScreen();
  expect(screen.getByText('Cook Selected Meal')).toBeOnTheScreen();
  expect(
    screen.getByRole('radio', { name: 'Pineapple Chicken', selected: true }),
  ).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('radio', { name: 'One Pan Potatoes & Chicken' }));
  expect(
    await screen.findByRole('radio', { name: 'One Pan Potatoes & Chicken', selected: true }),
  ).toBeOnTheScreen();
  expect(screen.getByText('251 kcal')).toBeOnTheScreen();
});

it('eats a recipe from its screen and undoes it', async () => {
  const pineappleChicken = 'a08e5851-f51c-5253-8fca-1134a67b24b2';
  await renderRouter('src/app', { initialUrl: `/recipe/${pineappleChicken}` });

  const eat = await screen.findByText(/^Eat This \+329 kcal$/);
  expect(screen.getByText(/^Fits your day · leaves 283 kcal/)).toBeOnTheScreen();
  const before = await pantry.list();

  // The mock services wait on real timers.
  jest.useRealTimers();
  await fireEvent.press(eat);
  expect(await screen.findByText(/^Added to /)).toBeOnTheScreen();
  expect(screen.getByText('329 kcal · 283 kcal left today')).toBeOnTheScreen();
  expect(screen.getByText('Added +329 kcal')).toBeOnTheScreen();
  expect((await pantry.list()).length).not.toBe(before.length);

  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  expect(await screen.findByText(/^Eat This \+329 kcal$/)).toBeOnTheScreen();
  expect(screen.queryByText(/^Added to /)).toBeNull();
  expect((await pantry.list()).map((item) => item.id).sort()).toEqual(
    before.map((item) => item.id).sort(),
  );
});
