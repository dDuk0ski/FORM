import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { BodyMetricsError, bodyMetricsService } from '@/api/bodyMetrics';
import { BODY_METRICS_STORAGE_KEY, UNITS_STORAGE_KEY } from '@/api/bodyMetrics.mock';
import { FOOD_LOG_STORAGE_KEY } from '@/api/foods.mock';
import ProgressModal from '@/app/(modals)/progress';
import { BodyActions } from '@/components/body';
import { useLoadSampleHistory } from '@/hooks/useProgress';
import { addDays, formatMonthYear, formatWeekdayDate, todayLocal } from '@/lib/dates';
import { buildServingLog } from '@/lib/nutrition';
import { SAMPLE_DAYS } from '@/lib/sampleHistory';
import { foodsFixture } from '@/mocks/foods';
import { createWrapper } from '@/test-utils/providers';
import type { BodyMetric } from '@/types/bodyMetrics';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
}));

const banana = foodsFixture.find((food) => food.id === 'f_0455')!;

/** createWrapper plus gcTime Infinity for mutations, so no timer keeps Jest alive. */
function createTestWrapper() {
  const result = createWrapper();
  result.queryClient.setDefaultOptions({
    queries: { retry: false, gcTime: Infinity },
    mutations: { retry: false, gcTime: Infinity },
  });
  return result;
}

const daysAgo = (days: number) => addDays(todayLocal(), -days);
const row = (days: number, weightKg: number): BodyMetric => ({
  date: daysAgo(days),
  weightKg,
  waistCm: null,
});

async function seedWeighIns(rows: BodyMetric[]) {
  await AsyncStorage.setItem(BODY_METRICS_STORAGE_KEY, JSON.stringify(rows));
}

async function storedWeighIns(): Promise<BodyMetric[]> {
  return JSON.parse((await AsyncStorage.getItem(BODY_METRICS_STORAGE_KEY)) ?? '[]');
}

/** One food log entry at noon on each of these days ago. */
async function seedFood(days: number[]) {
  const rows = days.map((ago, index) => {
    const [year, month, day] = daysAgo(ago).split('-').map(Number) as [number, number, number];
    return {
      ...buildServingLog({
        id: `le_${index}`,
        food: banana,
        serving: banana.servings[0]!,
        quantity: 1,
        loggedAt: new Date(year, month - 1, day, 12).toISOString(),
        meal: 'lunch',
      }),
      deleted_at: null,
    };
  });
  await AsyncStorage.setItem(FOOD_LOG_STORAGE_KEY, JSON.stringify(rows));
}

async function open() {
  const { wrapper } = createTestWrapper();
  await render(<ProgressModal />, { wrapper });
  await waitFor(() => {
    expect(screen.queryByText('Loading weigh-ins…')).toBeNull();
    expect(screen.queryByText('Loading activity…')).toBeNull();
  });
}

const tab = (name: string) => screen.getByRole('tab', { name });

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem(UNITS_STORAGE_KEY, 'metric');
  jest.clearAllMocks();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Progress screen: weight', () => {
  // 200, 20, 3 and 0 days ago: Year has all four, Month the last three, Week the last two.
  const history = [row(200, 85), row(20, 81), row(3, 80), row(0, 79.4)];

  it('shows the current weight, the month change and the chart by default', async () => {
    await seedWeighIns(history);
    await open();
    expect(screen.getByText('Progress')).toBeOnTheScreen();
    expect(screen.getByTestId('current-weight')).toHaveTextContent('79.4');
    expect(screen.getByLabelText('Current weight 79.4 kilograms')).toBeOnTheScreen();
    expect(tab('Month')).toBeSelected();
    expect(screen.getByText('-1.6 kg this month')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Weight from 81.0 to 79.4 kilograms over the last 30 days'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Weight')).toBeOnTheScreen();
  });

  it('switches to Week and Year with their own change and chart', async () => {
    await seedWeighIns(history);
    await open();

    await fireEvent.press(tab('Week'));
    expect(tab('Week')).toBeSelected();
    expect(screen.getByText('-0.6 kg this week')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Weight from 80.0 to 79.4 kilograms over the last 7 days'),
    ).toBeOnTheScreen();

    await fireEvent.press(tab('Year'));
    expect(screen.getByText('-5.6 kg this year')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Weight from 85.0 to 79.4 kilograms over the last 365 days'),
    ).toBeOnTheScreen();
    // The current weight is the same in every range.
    expect(screen.getByTestId('current-weight')).toHaveTextContent('79.4');
  });

  it('shows pounds for imperial units, converted once from kg', async () => {
    await AsyncStorage.setItem(UNITS_STORAGE_KEY, 'imperial');
    await seedWeighIns(history);
    await open();
    expect(screen.getByTestId('current-weight')).toHaveTextContent('175.0');
    expect(screen.getByText('lb')).toBeOnTheScreen();
    // 178.6 lb (81 kg) to 175.0 lb (79.4 kg).
    expect(screen.getByText('-3.6 lb this month')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Weight from 178.6 to 175.0 pounds over the last 30 days'),
    ).toBeOnTheScreen();
  });

  it('shows the month and year of the first weigh-in under the title', async () => {
    await seedWeighIns(history);
    await open();
    expect(screen.getByText(`Tracking since ${formatMonthYear(daysAgo(200))}`)).toBeOnTheScreen();
  });

  it('hides the change pill with one point in the range and shows a single dot', async () => {
    await seedWeighIns([row(20, 81), row(3, 80)]);
    await open();
    await fireEvent.press(tab('Week'));
    expect(screen.queryByTestId('progress-change-pill')).toBeNull();
    expect(screen.getByLabelText('Weight 80.0 kilograms on', { exact: false })).toBeOnTheScreen();
  });

  it('says so when the range has no weigh-ins, and still shows the current weight', async () => {
    await seedWeighIns([row(20, 81), row(21, 80)]);
    await open();
    await fireEvent.press(tab('Week'));
    expect(screen.getByText('No weigh-ins in the last 7 days.')).toBeOnTheScreen();
    expect(screen.getByTestId('current-weight')).toHaveTextContent('81.0');
  });

  it('with one weigh-in shows the number and asks for another', async () => {
    await seedWeighIns([row(0, 79.4)]);
    await open();
    expect(screen.getByTestId('current-weight')).toHaveTextContent('79.4');
    expect(screen.getByText('Log another weigh-in to see a trend.')).toBeOnTheScreen();
    expect(screen.queryByTestId('line-chart')).toBeNull();
    expect(screen.queryByTestId('progress-change-pill')).toBeNull();
  });

  it('with no weigh-ins offers to log one, which opens the weigh-in screen', async () => {
    await open();
    expect(screen.getByText('Log your first weigh-in to see your trend.')).toBeOnTheScreen();
    expect(screen.queryByText(/Tracking since/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Log weigh-in' }));
    expect(router.push).toHaveBeenCalledWith('/weigh-in');
  });

  it('shows the on-device notice in mock mode', async () => {
    await open();
    expect(screen.getByText('Sample data')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Your weigh-ins and food log are saved on this device only, not to your account.',
      ),
    ).toBeOnTheScreen();
  });

  it('shows a safe message, not the raw error, when weigh-ins cannot load', async () => {
    jest.spyOn(bodyMetricsService, 'list').mockRejectedValue(new Error('relation "x" denied'));
    await open();
    expect(screen.getByText('Your weigh-ins could not be loaded.')).toBeOnTheScreen();
    expect(screen.queryByText(/relation/)).toBeNull();
  });

  it('shows our own error message as written', async () => {
    jest
      .spyOn(bodyMetricsService, 'list')
      .mockRejectedValue(
        new BodyMetricsError('corrupt', 'Your saved weigh-ins could not be read.'),
      );
    await open();
    expect(screen.getAllByText('Your saved weigh-ins could not be read.').length).toBeGreaterThan(
      0,
    );
  });
});

describe('Progress screen: sample history', () => {
  it('loads 30 days of sample weigh-ins on this device when there are none', async () => {
    await open();
    expect(screen.getByText('Sample data, saved on this device only')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Load sample history' }));
    expect(await screen.findByTestId('line-chart')).toBeOnTheScreen();
    const stored = await storedWeighIns();
    expect(stored).toHaveLength(SAMPLE_DAYS);
    // Today is left free for a real weigh-in.
    expect(stored.some((r) => r.date === todayLocal())).toBe(false);
    expect(stored.every((r) => r.weightKg > 0 && r.waistCm === null)).toBe(true);
    expect(screen.queryByRole('button', { name: 'Load sample history' })).toBeNull();
  });

  it('is not offered once there is a weigh-in', async () => {
    await seedWeighIns([row(0, 79.4)]);
    await open();
    expect(screen.queryByRole('button', { name: 'Load sample history' })).toBeNull();
  });

  it('never overwrites an existing weigh-in', async () => {
    const real = { date: daysAgo(5), weightKg: 70.25, waistCm: 80 };
    await seedWeighIns([real]);
    const { wrapper } = createTestWrapper();
    const { result } = await renderHook(() => useLoadSampleHistory(), { wrapper });
    let written = 0;
    await act(async () => {
      written = await result.current.mutateAsync();
    });
    expect(written).toBe(SAMPLE_DAYS - 1);
    const stored = await storedWeighIns();
    expect(stored).toHaveLength(SAMPLE_DAYS);
    expect(stored.find((r) => r.date === real.date)).toEqual(real);
  });
});

describe('Progress screen: streak', () => {
  it('counts back from yesterday when today has nothing logged yet', async () => {
    await seedFood([1, 2]);
    await seedWeighIns([row(3, 80), row(5, 81)]);
    await open();
    expect(screen.getByText('3-day streak')).toBeOnTheScreen();
    expect(screen.getByText('Last 4 weeks')).toBeOnTheScreen();
  });

  it('includes today once something is logged today', async () => {
    await seedFood([0, 1]);
    await open();
    expect(screen.getByText('2-day streak')).toBeOnTheScreen();
  });

  it('says there is no streak when yesterday and today are empty', async () => {
    await seedFood([2, 3]);
    await open();
    expect(screen.getByText('No streak yet')).toBeOnTheScreen();
  });

  it('fills the 28-day grid for active days, with labels for each day', async () => {
    await seedFood([0, 10, 40]);
    await seedWeighIns([row(27, 80)]);
    await open();
    expect(screen.getAllByTestId('streak-day-active')).toHaveLength(3);
    expect(screen.getAllByTestId('streak-day-inactive')).toHaveLength(25);
    expect(screen.getByLabelText(`Active, ${formatWeekdayDate(daysAgo(10))}`)).toBeOnTheScreen();
    expect(screen.getByLabelText(`Active, ${formatWeekdayDate(daysAgo(27))}`)).toBeOnTheScreen();
    expect(screen.getByLabelText(`Not active, ${formatWeekdayDate(daysAgo(1))}`)).toBeOnTheScreen();
  });

  it('closes with the round back button', async () => {
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(router.back).toHaveBeenCalled();
  });
});

describe('BodyActions: View progress', () => {
  it('opens the Progress screen', async () => {
    await render(<BodyActions />, { wrapper: createTestWrapper().wrapper });
    await fireEvent.press(screen.getByRole('button', { name: 'View progress' }));
    expect(router.push).toHaveBeenCalledWith('/progress');
  });
});
