import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, screen } from '@testing-library/react-native';

import { env } from '@/api/env';
import { ml } from '@/api/ml';
import { TodayNutrition } from '@/components/food';
import { todayFixture } from '@/mocks/today';
import { createWrapper } from '@/test-utils/providers';

// The Nutrition card note on Log food. env is mutable here so each test picks a mode; the
// food log stays on the mock service (chosen at import), and GET /today is stubbed.
jest.mock('@/api/env', () => ({
  env: {
    useMocks: true,
    mlUrl: 'http://127.0.0.1:8000',
    supabaseUrl: 'http://127.0.0.1:54321',
    supabaseAnonKey: 'test-anon-key',
  },
}));

const SAMPLE = 'Targets are sample values until the nutrition service is connected.';
const ESTIMATE = 'Starting estimate from your profile. It adapts after 2-3 weeks of logging.';

beforeEach(async () => {
  await AsyncStorage.clear();
  env.useMocks = true;
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function renderNutrition() {
  const { wrapper } = createWrapper();
  await render(<TodayNutrition showHeadline={false} />, { wrapper });
  await screen.findByText('Nutrition');
}

describe('Nutrition targets note', () => {
  it('shows the sample-values note in mock mode', async () => {
    await renderNutrition();
    expect(await screen.findByText(SAMPLE)).toBeTruthy();
  });

  it('shows no note in real mode with adaptive targets, even if stub is set', async () => {
    env.useMocks = false;
    jest
      .spyOn(ml, 'getToday')
      .mockResolvedValue({ ...todayFixture, target_source: 'adaptive', stub: true });
    await renderNutrition();
    await screen.findByText(/\/ 2680 kcal/);
    expect(screen.queryByText(SAMPLE)).toBeNull();
    expect(screen.queryByText(ESTIMATE)).toBeNull();
  });

  it('shows the estimate note in real mode with formula targets', async () => {
    env.useMocks = false;
    const { stub: _stub, ...real } = todayFixture;
    jest.spyOn(ml, 'getToday').mockResolvedValue({ ...real, target_source: 'formula' });
    await renderNutrition();
    expect(await screen.findByText(ESTIMATE)).toBeTruthy();
    expect(screen.queryByText(SAMPLE)).toBeNull();
  });
});
