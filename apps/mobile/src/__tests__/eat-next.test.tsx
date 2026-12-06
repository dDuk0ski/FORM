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

it('sets the batch on the recipe screen and starts cooking it', async () => {
  const pineappleChicken = 'a08e5851-f51c-5253-8fca-1134a67b24b2';
  await renderRouter('src/app', { initialUrl: `/recipe/${pineappleChicken}` });

  // One serving's effect on the day; how many are eaten is asked at the end of cooking.
  expect(await screen.findByText(/^Fits your day · leaves 283 kcal/)).toBeOnTheScreen();
  const start = await screen.findByText(/^Start cooking · \d+ servings?$/);
  const servings = Number(/· (\d+)/.exec(String(start.props.children))?.[1]);

  await fireEvent.press(screen.getByRole('button', { name: 'Fewer servings to cook' }));
  const fewer = `Start cooking · ${servings - 1} ${servings - 1 === 1 ? 'serving' : 'servings'}`;
  expect(await screen.findByText(fewer)).toBeOnTheScreen();
  expect(screen.queryByText(/^Eat This/)).toBeNull();

  await fireEvent.press(screen.getByText(fewer));
  expect(await screen.findByText('Next step')).toBeOnTheScreen();
});
