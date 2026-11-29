import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import { BodyMetricsError, SIGN_IN_TO_SAVE, bodyMetricsService } from '@/api/bodyMetrics';
import { BODY_METRICS_STORAGE_KEY, UNITS_STORAGE_KEY } from '@/api/bodyMetrics.mock';
import WeighInModal from '@/app/(modals)/weigh-in';
import { BodyActions, formatEntryDate } from '@/components/body';
import { todayLocal } from '@/lib/dates';
import { lbToKg } from '@/lib/units';
import { createWrapper } from '@/test-utils/providers';
import type { BodyMetric } from '@/types/bodyMetrics';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
}));

/**
 * createWrapper plus gcTime Infinity for mutations (it already does this for queries), so a
 * finished mutation leaves no 5-minute garbage-collection timer keeping Jest alive.
 */
function createTestWrapper() {
  const result = createWrapper();
  result.queryClient.setDefaultOptions({
    queries: { retry: false, gcTime: Infinity },
    mutations: { retry: false, gcTime: Infinity },
  });
  return result;
}

/** The local date `daysAgo` days before today, "YYYY-MM-DD". */
function daysAgo(days: number): string {
  const now = new Date();
  return todayLocal(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));
}

async function seed(rows: BodyMetric[]) {
  await AsyncStorage.setItem(BODY_METRICS_STORAGE_KEY, JSON.stringify(rows));
}

async function stored(): Promise<BodyMetric[]> {
  return JSON.parse((await AsyncStorage.getItem(BODY_METRICS_STORAGE_KEY)) ?? '[]');
}

async function open() {
  const { wrapper } = createTestWrapper();
  await render(<WeighInModal />, { wrapper });
  // Ready once the list has loaded (empty state or rows).
  await screen.findByRole('header', { name: 'Recent weigh-ins' });
  await waitFor(() => expect(screen.queryByText('Loading weigh-ins…')).toBeNull());
}

const weightBox = (unit = 'pounds') => screen.getByLabelText(`Weight in ${unit}`);
const pressSave = () => fireEvent.press(screen.getByRole('button', { name: 'Log weight' }));

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Weigh-in screen', () => {
  it('shows the on-device notice and the empty state in mock mode', async () => {
    await open();
    expect(screen.getByText('Sample data')).toBeOnTheScreen();
    expect(
      screen.getByText('Your weigh-ins are saved on this device only, not to your account.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('No weigh-ins yet.')).toBeOnTheScreen();
  });

  it.each([
    ['', 'Enter your weight.'],
    ['0', 'Weight must be more than 0.'],
    ['5000', 'Enter a weight between 44 and 880 lb.'],
    ['abc', 'Enter your weight as a number, like 72.5.'],
  ])('shows an inline error for %j and does not save', async (text, message) => {
    const save = jest.spyOn(bodyMetricsService, 'save');
    await open();
    await fireEvent.changeText(weightBox(), text);
    await pressSave();
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(save).not.toHaveBeenCalled();
  });

  it('validates the optional waist only when something is typed', async () => {
    await open();
    await fireEvent.changeText(weightBox(), '173');
    await fireEvent.press(screen.getByRole('button', { name: 'Add waist' }));
    await fireEvent.changeText(screen.getByLabelText('Waist in inches, optional'), '500');
    await pressSave();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Enter a waist between 8 and 118 in.',
    );
    expect(await stored()).toEqual([]);
  });

  it('stores an imperial weight in kg, and an empty waist as null', async () => {
    await open();
    await fireEvent.changeText(weightBox(), '173');
    await pressSave();
    expect(await screen.findByText('Saved')).toBeOnTheScreen();
    expect(await stored()).toEqual([{ date: todayLocal(), weightKg: 78.47, waistCm: null }]);
  });

  it('stores a metric weight as typed, with a comma decimal and a waist in cm', async () => {
    await AsyncStorage.setItem(UNITS_STORAGE_KEY, 'metric');
    await open();
    expect(screen.getByText('kg')).toBeOnTheScreen();
    await fireEvent.changeText(weightBox('kilograms'), '72,5');
    await fireEvent.press(screen.getByRole('button', { name: 'Add waist' }));
    await fireEvent.changeText(screen.getByLabelText('Waist in centimeters, optional'), '81');
    await pressSave();
    expect(await screen.findByText('Saved')).toBeOnTheScreen();
    expect(await stored()).toEqual([{ date: todayLocal(), weightKg: 72.5, waistCm: 81 }]);
  });

  it('shows the unit from useUnits: lb by default', async () => {
    await open();
    expect(screen.getByText('lb')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add waist' }));
    expect(screen.getByText('Waist (in, optional)')).toBeOnTheScreen();
  });

  it('says "Updated" when saving again on the same day, and keeps one row', async () => {
    await open();
    await fireEvent.changeText(weightBox(), '173');
    await pressSave();
    expect(await screen.findByText('Saved')).toBeOnTheScreen();

    await fireEvent.changeText(weightBox(), '172.4');
    expect(screen.queryByText('Saved')).toBeNull();
    await pressSave();
    expect(await screen.findByText("Updated today's weigh-in")).toBeOnTheScreen();
    expect(await stored()).toEqual([{ date: todayLocal(), weightKg: 78.2, waistCm: null }]);
  });

  it("prefills the boxes with today's saved values", async () => {
    await seed([{ date: todayLocal(), weightKg: lbToKg(173), waistCm: 81.28 }]);
    await open();
    expect(weightBox().props.value).toBe('173.0');
    expect(screen.getByLabelText('Waist in inches, optional').props.value).toBe('32.0');
  });

  it('lists the last 7 weigh-ins newest first, with the change from the entry before', async () => {
    const lbs = [172.6, 173, 173.4, 173.4, 174, 175.2, 175, 176]; // today, then each day back
    await seed(
      lbs.map((lb, i) => ({ date: daysAgo(i), weightKg: lbToKg(lb), waistCm: null })).reverse(),
    );
    await open();

    const rows = screen.getAllByTestId(/^weigh-in-row-/);
    expect(rows).toHaveLength(7);
    expect(rows.map((row) => row.props.testID)).toEqual(
      [0, 1, 2, 3, 4, 5, 6].map((i) => `weigh-in-row-${daysAgo(i)}`),
    );
    expect(within(rows[0]!).getByText('Today')).toBeOnTheScreen();
    expect(within(rows[1]!).getByText('Yesterday')).toBeOnTheScreen();
    expect(within(rows[2]!).getByText(formatEntryDate(daysAgo(2)))).toBeOnTheScreen();
    expect(rows.map((row) => row.props.accessibilityLabel)).toEqual([
      'Today, 172.6 lb, change -0.4 lb',
      'Yesterday, 173.0 lb, change -0.4 lb',
      `${formatEntryDate(daysAgo(2))}, 173.4 lb, change 0.0 lb`,
      `${formatEntryDate(daysAgo(3))}, 173.4 lb, change -0.6 lb`,
      `${formatEntryDate(daysAgo(4))}, 174.0 lb, change -1.2 lb`,
      `${formatEntryDate(daysAgo(5))}, 175.2 lb, change +0.2 lb`,
      // The 7th row's change uses the 8th entry, which is not shown.
      `${formatEntryDate(daysAgo(6))}, 175.0 lb, change -1.0 lb`,
    ]);
    // What is on screen, not just what a screen reader hears.
    expect(within(rows[0]!).getByText('172.6 lb')).toBeOnTheScreen();
    expect(within(rows[0]!).getByText('-0.4 lb')).toBeOnTheScreen();
    expect(within(rows[5]!).getByText('+0.2 lb')).toBeOnTheScreen();
  });

  it('shows no change for the only (oldest) entry', async () => {
    await seed([{ date: daysAgo(1), weightKg: 80, waistCm: 90 }]);
    await open();
    const row = screen.getByTestId(`weigh-in-row-${daysAgo(1)}`);
    expect(row.props.accessibilityLabel).toBe('Yesterday, 176.4 lb, Waist 35.4 in');
  });

  it('shows the real-mode "Sign in" error from the service', async () => {
    jest
      .spyOn(bodyMetricsService, 'save')
      .mockRejectedValue(new BodyMetricsError('signed_out', SIGN_IN_TO_SAVE));
    await open();
    await fireEvent.changeText(weightBox(), '173');
    await pressSave();
    expect(await screen.findByRole('alert')).toHaveTextContent('Sign in to save your weight.');
  });

  it('never shows the text of an unexpected error', async () => {
    jest.spyOn(bodyMetricsService, 'save').mockRejectedValue(new Error('raw server text'));
    await open();
    await fireEvent.changeText(weightBox(), '173');
    await pressSave();
    expect(await screen.findByRole('alert')).toHaveTextContent('Your weigh-in could not be saved.');
    expect(screen.queryByText('raw server text')).toBeNull();
  });

  it('disables Save while saving', async () => {
    let finish: (value: BodyMetric) => void = () => undefined;
    jest.spyOn(bodyMetricsService, 'save').mockImplementation(
      () =>
        new Promise<BodyMetric>((resolve) => {
          finish = resolve;
        }),
    );
    await open();
    await fireEvent.changeText(weightBox(), '173');
    await pressSave();

    const button = await screen.findByRole('button', { name: 'Log weight' });
    await waitFor(() => expect(button).toBeDisabled());
    expect(screen.getByText('Saving…')).toBeOnTheScreen();

    await act(async () => finish({ date: todayLocal(), weightKg: 78.47, waistCm: null }));
    expect(await screen.findByText('Saved')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Log weight' })).toBeEnabled();
  });

  it('shows an error state when the list cannot load', async () => {
    jest
      .spyOn(bodyMetricsService, 'list')
      .mockRejectedValue(new BodyMetricsError('signed_out', 'Sign in to see your weigh-ins.'));
    const { wrapper } = createTestWrapper();
    await render(<WeighInModal />, { wrapper });
    expect(await screen.findByText('Sign in to see your weigh-ins.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
  });

  it('steps the weight by the +/- buttons', async () => {
    await open();
    await fireEvent.changeText(weightBox(), '173');
    await fireEvent.press(screen.getByRole('button', { name: 'Add 1 lb' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Subtract 0.1 lb' }));
    expect(weightBox().props.value).toBe('173.9');
  });

  it('closes with the back button', async () => {
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(router.back).toHaveBeenCalledTimes(1);
  });
});

describe('BodyActions', () => {
  it('opens the weigh-in screen', async () => {
    await render(<BodyActions />, { wrapper: createTestWrapper().wrapper });
    await fireEvent.press(screen.getByRole('button', { name: 'Log weigh-in' }));
    expect(router.push).toHaveBeenCalledWith('/weigh-in');
  });
});
