import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { auth } from '@/api/auth';
import { onboarding } from '@/api/onboarding';

// The root layout only shows the tabs to a signed-in, onboarded user, so start as one.
beforeEach(() => {
  jest.spyOn(auth, 'getSession').mockResolvedValue({ user: { id: 'u1', email: 'test@example.com' } });
  jest.spyOn(onboarding, 'isComplete').mockResolvedValue(true);
});

// On main, Today's Quick log "Meal" button is the entry point to food logging. It opens the Log
// food modal with the search, the Nutrition card and the Logged today list. (The PR #5 Meal
// quick action test is deferred until that PR merges.)
it('opens Log food with the nutrition card and log from Today', async () => {
  await renderRouter('src/app');

  await fireEvent.press(await screen.findByRole('button', { name: 'Quick add' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Log meal' }));

  expect(await screen.findByRole('header', { name: 'Log food' })).toBeOnTheScreen();
  expect(screen.getByLabelText('Search foods')).toBeOnTheScreen();
  expect(await screen.findByRole('header', { name: 'Logged today' })).toBeOnTheScreen();
  // Consumed is summed from logged entries, so it is 0 before anything is logged.
  expect(await screen.findByText(/^0 \/ \d+ kcal$/)).toBeOnTheScreen();
});
