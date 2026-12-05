import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { auth } from '@/api/auth';
import { onboarding } from '@/api/onboarding';

beforeEach(() => {
  jest
    .spyOn(auth, 'getSession')
    .mockResolvedValue({ user: { id: 'u1', email: 'test@example.com' } });
  jest.spyOn(onboarding, 'isComplete').mockResolvedValue(true);
});

it('opens the weekly report from Today and shows every section', async () => {
  await renderRouter('src/app');
  const open = await screen.findByRole('button', { name: 'Weekly report' });
  // renderRouter turns on fake timers; the report's query needs real ones to settle.
  jest.useRealTimers();
  await fireEvent.press(open);

  expect(await screen.findByRole('header', { name: 'Weekly report' })).toBeOnTheScreen();
  for (const section of ['Weight', 'Calories', 'Protein', 'Strength', 'Nutrients']) {
    expect(await screen.findByRole('header', { name: section })).toBeOnTheScreen();
  }
  expect(screen.getByText(/Your trend weight fell/)).toBeOnTheScreen();
  expect(screen.getByText('Back squat')).toBeOnTheScreen();
  expect(screen.getByText(/Vitamin D averaged 20% of its daily value/)).toBeOnTheScreen();
});
