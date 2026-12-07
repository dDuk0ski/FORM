import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { BodyMetricsError, bodyMetricsService } from '@/api/bodyMetrics';
import { BODY_METRICS_STORAGE_KEY, UNITS_STORAGE_KEY } from '@/api/bodyMetrics.mock';
import { insightsService } from '@/api/insights';
import { sampleTraining } from '@/api/insights.mock';
import { PROFILE_GOAL_STORAGE_KEY } from '@/api/profile.mock';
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
    expect(screen.queryByText('Loading lifts…')).toBeNull();
  });
}

const tab = (name: string) => screen.getByRole('tab', { name });

/** The chart draws once it knows its width, which only a layout event gives it in tests. */
async function layOutChart() {
  await fireEvent(screen.getByTestId('trend-chart'), 'layout', {
    nativeEvent: { layout: { width: 320, height: 200, x: 0, y: 0 } },
  });
}

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem(UNITS_STORAGE_KEY, 'metric');
  await AsyncStorage.setItem(PROFILE_GOAL_STORAGE_KEY, 'lose');
  jest.clearAllMocks();
  // No training unless a test says so, so streaks and the calendar only show what it seeds.
  jest.spyOn(insightsService, 'training').mockResolvedValue([]);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Progress screen: weight', () => {
  // 200, 20, 3 and 0 days ago: Year has all four, Month the last three, Week the last two.
  const history = [row(200, 85), row(20, 81), row(3, 80), row(0, 79.4)];

  it('shows the latest weigh-in, the month story against the goal and the trend chart', async () => {
    await seedWeighIns(history);
    await open();
    expect(screen.getByText('Progress')).toBeOnTheScreen();
    expect(screen.getByTestId('current-weight')).toHaveTextContent('79.4');
    expect(screen.getByLabelText('Latest weigh-in 79.4 kilograms')).toBeOnTheScreen();
    expect(tab('Month')).toBeSelected();
    expect(screen.getByText('Goal: lose weight')).toBeOnTheScreen();
    expect(screen.getByTestId('weight-story')).toHaveTextContent(
      '\u22121.3 kg in 4 weeks, on pace for your goal.',
    );
    expect(screen.getByText('Trend 83.7 kg, smoothing out day-to-day swings')).toBeOnTheScreen();
    expect(
      screen.getByLabelText(
        /^Trend weight from 84\.6 to 83\.7 kilograms over the last 30 days\. If this pace holds, about [\d.]+ kilograms by /,
      ),
    ).toBeOnTheScreen();
    // Three weigh-ins in the month: three faint dots under the trend line, and the band ahead.
    await layOutChart();
    expect(screen.getAllByTestId('trend-raw-dot')).toHaveLength(3);
    expect(screen.getAllByTestId('trend-segment')).toHaveLength(2);
    expect(screen.getAllByTestId('trend-band').length).toBeGreaterThan(0);
    expect(
      screen.getByText('Next 2 weeks at this pace', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
  });

  it('retells the story for Week and Year', async () => {
    await seedWeighIns(history);
    await open();

    await fireEvent.press(tab('Week'));
    expect(tab('Week')).toBeSelected();
    expect(screen.getByTestId('weight-story')).toHaveTextContent(
      '\u22120.9 kg in 1 week, faster than the steady loss your goal aims for.',
    );

    await fireEvent.press(tab('Year'));
    expect(screen.getByTestId('weight-story')).toHaveTextContent(
      '\u22121.3 kg in 7 months, about level, while your goal is to lose.',
    );
    await layOutChart();
    expect(screen.getAllByTestId('trend-raw-dot')).toHaveLength(4);
    // The latest weigh-in is the same in every range.
    expect(screen.getByTestId('current-weight')).toHaveTextContent('79.4');
  });

  it('judges the same trend against a maintain goal', async () => {
    await AsyncStorage.setItem(PROFILE_GOAL_STORAGE_KEY, 'maintain');
    await seedWeighIns(history);
    await open();
    expect(screen.getByText('Goal: maintain')).toBeOnTheScreen();
    expect(screen.getByTestId('weight-story')).toHaveTextContent(
      /drifting from your goal to maintain\.$/,
    );
  });

  it('shows pounds for imperial units, converted once from kg', async () => {
    await AsyncStorage.setItem(UNITS_STORAGE_KEY, 'imperial');
    await seedWeighIns(history);
    await open();
    expect(screen.getByTestId('current-weight')).toHaveTextContent('175.0');
    expect(screen.getByText('lb')).toBeOnTheScreen();
    expect(screen.getByTestId('weight-story')).toHaveTextContent(
      '\u22122.9 lb in 4 weeks, on pace for your goal.',
    );
    expect(
      screen.getByLabelText(/^Trend weight from 186\.5 to 184\.5 pounds over the last 30 days/),
    ).toBeOnTheScreen();
  });

  it('shows the month and year of the first weigh-in under the title', async () => {
    await seedWeighIns(history);
    await open();
    expect(screen.getByText(`Tracking since ${formatMonthYear(daysAgo(200))}`)).toBeOnTheScreen();
  });

  it('shows a single dot with one weigh-in in the range', async () => {
    await seedWeighIns([row(20, 81), row(3, 80)]);
    await open();
    await fireEvent.press(tab('Week'));
    await layOutChart();
    expect(screen.getAllByTestId('trend-raw-dot')).toHaveLength(1);
    expect(screen.getByLabelText('Weight 80.0 kilograms on', { exact: false })).toBeOnTheScreen();
  });

  it('says so when the range has no weigh-ins, and still shows the current weight', async () => {
    await seedWeighIns([row(20, 81), row(21, 80)]);
    await open();
    await fireEvent.press(tab('Week'));
    expect(screen.getByText('No weigh-ins in the last 7 days.')).toBeOnTheScreen();
    expect(screen.getByTestId('current-weight')).toHaveTextContent('81.0');
  });

  it('with one weigh-in shows the number, no made-up trend, and invites tomorrow’s', async () => {
    await seedWeighIns([row(0, 79.4)]);
    await open();
    expect(screen.getByTestId('current-weight')).toHaveTextContent('79.4');
    expect(screen.getByText('That’s your starting point.')).toBeOnTheScreen();
    expect(screen.getByText(/Weigh in again tomorrow and your trend begins/)).toBeOnTheScreen();
    expect(screen.queryByTestId('trend-chart')).toBeNull();
    expect(screen.queryByTestId('weight-story')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Weigh in' }));
    expect(router.push).toHaveBeenCalledWith('/weigh-in');
  });

  it('calls two weigh-ins a day apart early instead of judging the pace', async () => {
    await seedWeighIns([row(1, 80), row(0, 79.6)]);
    await open();
    expect(screen.getByTestId('weight-story')).toHaveTextContent(
      /so far\. A few more weigh-ins will firm up the trend\.$/,
    );
    expect(screen.queryAllByTestId('trend-band')).toHaveLength(0);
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
    expect(await screen.findByTestId('trend-chart')).toBeOnTheScreen();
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

describe('Progress screen: consistency', () => {
  it('counts back from yesterday when today has nothing logged yet', async () => {
    await seedFood([1, 2]);
    await seedWeighIns([row(3, 80), row(5, 81)]);
    await open();
    expect(screen.getByTestId('streak-headline')).toHaveTextContent('3-day streak');
    expect(
      screen.getByText('Your best yet. Log anything today to keep it going.'),
    ).toBeOnTheScreen();
  });

  it('includes today once something is logged today, and counts training days', async () => {
    jest
      .spyOn(insightsService, 'training')
      .mockResolvedValue([
        { date: daysAgo(1), exercise: 'Squat', weight_kg: 100, reps: 5, rir: 2 },
      ]);
    await seedFood([0, 2]);
    await open();
    expect(screen.getByTestId('streak-headline')).toHaveTextContent('3-day streak');
    expect(screen.getByText('Your best yet. Today counts.')).toBeOnTheScreen();
  });

  it('invites a start when yesterday and today are empty, and names the best run', async () => {
    await seedFood([2, 3, 4]);
    await open();
    expect(screen.getByTestId('streak-headline')).toHaveTextContent('Start a streak today');
    expect(
      screen.getByText('Best: 3 days. Log a meal, a workout or a weigh-in to begin.'),
    ).toBeOnTheScreen();
  });

  it('fills the six-week calendar and says what happened on each day', async () => {
    jest
      .spyOn(insightsService, 'training')
      .mockResolvedValue([
        { date: daysAgo(10), exercise: 'Squat', weight_kg: 100, reps: 5, rir: 2 },
      ]);
    await seedFood([0, 10, 60]);
    await seedWeighIns([row(10, 80)]);
    await open();
    expect(screen.getAllByTestId('calendar-day-3')).toHaveLength(1);
    expect(screen.getAllByTestId('calendar-day-1')).toHaveLength(1);
    expect(screen.queryAllByTestId('calendar-day-2')).toHaveLength(0);
    expect(
      screen.getByLabelText(`Food, training and weigh-in, ${formatWeekdayDate(daysAgo(10))}`),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText(`Food, ${formatWeekdayDate(todayLocal())}, today`),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText(`Nothing logged, ${formatWeekdayDate(daysAgo(1))}`),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Training: 1 of the last \d+ days$/)).toBeOnTheScreen();
  });

  it('closes with the round back button', async () => {
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(router.back).toHaveBeenCalled();
  });
});

describe('Progress screen: strength records', () => {
  it('shows each main lift with its month change, best and a fresh record', async () => {
    jest.spyOn(insightsService, 'training').mockResolvedValue(sampleTraining(todayLocal()));
    await open();
    expect(screen.getByText('Barbell full squat')).toBeOnTheScreen();
    expect(screen.getByText('Barbell bench press')).toBeOnTheScreen();
    expect(screen.getByText('Barbell romanian deadlift')).toBeOnTheScreen();
    expect(screen.getAllByText(/^\+\d+ kg this month$/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/^Best \d+ kg on /).length).toBe(3);
  });

  it('marks a new best set this week, in words', async () => {
    jest.spyOn(insightsService, 'training').mockResolvedValue([
      { date: daysAgo(40), exercise: 'Squat', weight_kg: 100, reps: 5, rir: 0 },
      { date: daysAgo(2), exercise: 'Squat', weight_kg: 110, reps: 5, rir: 0 },
    ]);
    await open();
    expect(screen.getByText('New best')).toBeOnTheScreen();
    expect(screen.getByText('+12 kg this month')).toBeOnTheScreen();
    expect(
      screen.getByLabelText(/^Squat\. \+12 kg this month\. New best this week\. Best 128 kg/),
    ).toBeOnTheScreen();
  });

  it('invites a workout when there are no sets', async () => {
    await open();
    expect(
      screen.getByText(/Log a few workouts and your strongest sets show up here/),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Go to Train' }));
    expect(router.push).toHaveBeenCalledWith('/train');
  });

  it('says so when training cannot load', async () => {
    jest.spyOn(insightsService, 'training').mockRejectedValue(new Error('boom'));
    await open();
    expect(screen.getByText('Your training history could not be loaded.')).toBeOnTheScreen();
    expect(screen.queryByText('boom')).toBeNull();
  });
});

describe('BodyActions: View progress', () => {
  it('opens the Progress screen', async () => {
    await render(<BodyActions />, { wrapper: createTestWrapper().wrapper });
    await fireEvent.press(screen.getByRole('button', { name: 'View progress' }));
    expect(router.push).toHaveBeenCalledWith('/progress');
  });
});
