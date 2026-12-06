import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { auth } from '@/api/auth';
import { onboarding } from '@/api/onboarding';

beforeEach(() => {
  jest.spyOn(auth, 'getSession').mockResolvedValue({ user: { id: 'u1', email: 'test@example.com' } });
  jest.spyOn(onboarding, 'isComplete').mockResolvedValue(true);
});

it('shows the brief and macros, and quick add from the tab bar', async () => {
  await renderRouter('src/app');

  expect(await screen.findByText("Today's brief")).toBeOnTheScreen();
  expect(
    screen.getByText('Weight trend fell 0.4 kg over 14 days on 2,560 kcal average.'),
  ).toBeOnTheScreen();
  expect(screen.getByText('Aim for 40 g at dinner.')).toBeOnTheScreen();
  expect(
    screen.getByText('Magnesium has averaged 55% of its daily value this week.'),
  ).toBeOnTheScreen();
  expect(screen.getByText('Low magnesium')).toBeOnTheScreen();

  expect(screen.getByText('175 g left')).toBeOnTheScreen();

  // Quick log lives behind the tab bar's + now.
  await fireEvent.press(screen.getByRole('button', { name: 'Quick add' }));
  for (const name of ['Log meal', 'Log weigh in', 'Log workout', 'Log check in']) {
    expect(await screen.findByRole('button', { name })).toBeOnTheScreen();
  }
  expect(screen.getByRole('button', { name: 'Add a glass of water' })).toBeOnTheScreen();
});

it('shows the eight micronutrients on the Details page', async () => {
  await renderRouter('src/app');
  await fireEvent.press(await screen.findByRole('button', { name: 'Details' }));

  expect(await screen.findByText('Vitamin D')).toBeOnTheScreen();
  expect(screen.getByText(/198 mg · 47% of daily value/)).toBeOnTheScreen();
  expect(screen.getByText(/1,640 mg · 71% of limit/)).toBeOnTheScreen();
  expect(screen.getByText(/low this week/)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Macros' })).toBeOnTheScreen();
});
