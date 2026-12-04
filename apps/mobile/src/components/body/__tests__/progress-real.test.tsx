import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react-native';

import { BODY_METRICS_DATA_SOURCE, bodyMetricsService } from '@/api/bodyMetrics';
import { foodService } from '@/api/foods';
import ProgressModal from '@/app/(modals)/progress';
import { useLoadSampleHistory } from '@/hooks/useProgress';
import { createWrapper } from '@/test-utils/providers';

// The Progress screen in REAL mode (EXPO_PUBLIC_USE_MOCKS=0). The services are spied on, so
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
  router: { push: jest.fn(), back: jest.fn() },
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
  jest.spyOn(bodyMetricsService, 'list').mockResolvedValue([]);
  jest.spyOn(bodyMetricsService, 'getUnits').mockResolvedValue('metric');
  jest.spyOn(foodService, 'activeDays').mockResolvedValue([]);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Progress screen in real mode', () => {
  it('uses the real data source', () => {
    expect(BODY_METRICS_DATA_SOURCE).toBe('api');
  });

  it('never offers sample history and shows no on-device notice', async () => {
    const { wrapper } = createTestWrapper();
    await render(<ProgressModal />, { wrapper });
    expect(await screen.findByText('Log your first weigh-in to see your trend.')).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByText('Loading activity…')).toBeNull());
    expect(screen.queryByRole('button', { name: 'Load sample history' })).toBeNull();
    expect(screen.queryByText('Sample data')).toBeNull();
  });

  it('refuses to write sample weigh-ins', async () => {
    const save = jest.spyOn(bodyMetricsService, 'save');
    const { wrapper } = createTestWrapper();
    const { result } = await renderHook(() => useLoadSampleHistory(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync()).rejects.toMatchObject({
        code: 'not_available',
      });
    });
    expect(save).not.toHaveBeenCalled();
    expect(bodyMetricsService.list).not.toHaveBeenCalledWith(100_000);
  });
});
