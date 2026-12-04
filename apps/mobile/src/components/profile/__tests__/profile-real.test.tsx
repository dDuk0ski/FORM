import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { bodyMetricsService } from '@/api/bodyMetrics';
import { PROFILE_DATA_SOURCE, profileService } from '@/api/profile';
import ProfileScreen from '@/app/(tabs)/profile';
import { createWrapper } from '@/test-utils/providers';

// The Profile tab in REAL mode (EXPO_PUBLIC_USE_MOCKS=0). The services are spied on, so
// nothing reaches the network.

jest.mock('@/api/env', () => ({
  env: {
    useMocks: false,
    mlUrl: 'http://127.0.0.1:8000',
    supabaseUrl: 'http://127.0.0.1:54321',
    supabaseAnonKey: 'test-anon-key',
  },
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
}));

function createTestWrapper() {
  const result = createWrapper();
  result.queryClient.setDefaultOptions({
    queries: { retry: false, gcTime: Infinity },
    mutations: { retry: false, gcTime: Infinity },
  });
  return result;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest
    .spyOn(bodyMetricsService, 'list')
    .mockResolvedValue([{ date: '2026-11-01', weightKg: 78.47, waistCm: null }]);
  jest.spyOn(bodyMetricsService, 'getUnits').mockResolvedValue('metric');
  jest.spyOn(profileService, 'get').mockResolvedValue({
    goal: null,
    units: 'metric',
    heightCm: 180,
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('uses the real services and shows no device-only notice', async () => {
  expect(PROFILE_DATA_SOURCE).toBe('api');
  await render(<ProfileScreen />, { wrapper: createTestWrapper().wrapper });
  await waitFor(() => expect(screen.getByTestId('latest-weight')).toHaveTextContent('78.5 kg'));
  expect(screen.queryByText('Sample data')).toBeNull();
});

it('an unknown goal selects no pill, and picking one saves only the goal', async () => {
  const saved = { goal: 'gain', units: 'metric', heightCm: 180 } as const;
  // Like the server: after the update, reads return the new goal.
  const update = jest.spyOn(profileService, 'update').mockImplementation(async () => {
    jest.spyOn(profileService, 'get').mockResolvedValue(saved);
    return saved;
  });
  await render(<ProfileScreen />, { wrapper: createTestWrapper().wrapper });
  await waitFor(() => expect(screen.getByRole('radio', { name: 'Gain' })).toBeOnTheScreen());
  for (const name of ['Lose', 'Maintain', 'Gain']) {
    expect(screen.getByRole('radio', { name })).not.toBeChecked();
  }

  await fireEvent.press(screen.getByRole('radio', { name: 'Gain' }));

  await waitFor(() => expect(screen.getByRole('radio', { name: 'Gain' })).toBeChecked());
  expect(update).toHaveBeenCalledWith({ goal: 'gain' });
});
