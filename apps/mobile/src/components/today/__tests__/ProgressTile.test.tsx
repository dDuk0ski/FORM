import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { BODY_METRICS_STORAGE_KEY, UNITS_STORAGE_KEY } from '@/api/bodyMetrics.mock';
import { PROFILE_GOAL_STORAGE_KEY } from '@/api/profile.mock';
import { ProgressTile } from '@/components/today';
import { addDays, todayLocal } from '@/lib/dates';
import { createWrapper } from '@/test-utils/providers';
import type { BodyMetric } from '@/types/bodyMetrics';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const row = (ago: number, weightKg: number): BodyMetric => ({
  date: addDays(todayLocal(), -ago),
  weightKg,
  waistCm: null,
});

async function seed(rows: BodyMetric[]) {
  await AsyncStorage.setItem(BODY_METRICS_STORAGE_KEY, JSON.stringify(rows));
}

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem(UNITS_STORAGE_KEY, 'metric');
  await AsyncStorage.setItem(PROFILE_GOAL_STORAGE_KEY, 'lose');
  jest.clearAllMocks();
});

it('asks for a first weigh-in and opens the weigh-in sheet', async () => {
  await render(<ProgressTile />, { wrapper: createWrapper().wrapper });
  const tile = await screen.findByRole('button', { name: 'Progress. Add your first weigh-in' });
  expect(screen.getByText('Weigh in to start your trend.')).toBeOnTheScreen();
  await fireEvent.press(tile);
  expect(router.push).toHaveBeenCalledWith('/weigh-in');
});

it('with one weigh-in shows it and invites tomorrow’s, with no trend line', async () => {
  await seed([row(0, 80)]);
  await render(<ProgressTile />, { wrapper: createWrapper().wrapper });
  expect(await screen.findByText('80.0 kg')).toBeOnTheScreen();
  expect(screen.getByText('Weigh in tomorrow to start your trend.')).toBeOnTheScreen();
  expect(screen.queryByTestId('progress-tile-change')).toBeNull();
});

it('shows the four-week change with its direction in words and opens Progress', async () => {
  // Daily for 40 days, losing about 0.4 kg a week.
  await seed(Array.from({ length: 40 }, (_, i) => row(39 - i, 84 - (0.4 / 7) * i)));
  await render(<ProgressTile />, { wrapper: createWrapper().wrapper });
  const change = await screen.findByTestId('progress-tile-change');
  expect(change).toHaveTextContent(/^−\d\.\d kg · 4 wk$/);
  expect(screen.getByText('On pace')).toBeOnTheScreen();
  const tile = screen.getByRole('button', {
    name: /^Progress\. Latest weigh-in 81\.8 kg\. Trend down \d\.\d kg in 4 weeks, on pace\. Opens progress$/,
  });
  await fireEvent.press(tile);
  expect(router.push).toHaveBeenCalledWith('/progress');
});
