import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { bodyMetricsService } from '@/api/bodyMetrics';
import { UNITS_STORAGE_KEY } from '@/api/bodyMetrics.mock';
import {
  BODY_METRICS_KEY,
  UNITS_KEY,
  useBodyMetrics,
  useSaveWeighIn,
  useUnits,
} from '@/hooks/useBodyMetrics';
import { todayLocal } from '@/lib/dates';
import { createWrapper } from '@/test-utils/providers';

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

async function setup() {
  const { queryClient, wrapper } = createTestWrapper();
  const hook = await renderHook(
    () => ({ list: useBodyMetrics(), units: useUnits(), save: useSaveWeighIn() }),
    { wrapper },
  );
  return { queryClient, ...hook };
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('useBodyMetrics / useUnits', () => {
  it('uses the agreed query keys', async () => {
    const { queryClient, result } = await setup();
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
    await waitFor(() => expect(result.current.units.isSuccess).toBe(true));
    expect(queryClient.getQueryData(BODY_METRICS_KEY)).toEqual([]);
    expect(queryClient.getQueryData(UNITS_KEY)).toBe('imperial');
    expect(BODY_METRICS_KEY).toEqual(['body-metrics']);
    expect(UNITS_KEY).toEqual(['profile-units']);
  });

  it('reads the units preference', async () => {
    await AsyncStorage.setItem(UNITS_STORAGE_KEY, 'metric');
    const { result } = await setup();
    await waitFor(() => expect(result.current.units.data).toBe('metric'));
  });

  it('surfaces a service error', async () => {
    jest.spyOn(bodyMetricsService, 'list').mockRejectedValue(new Error('nope'));
    const { result } = await setup();
    await waitFor(() => expect(result.current.list.isError).toBe(true));
  });
});

describe('useSaveWeighIn', () => {
  it("saves under the device's local date and shows it in the list", async () => {
    const save = jest.spyOn(bodyMetricsService, 'save');
    const { result } = await setup();
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));

    await act(() => result.current.save.mutate({ weightKg: 78.47, waistCm: null }));
    await waitFor(() => expect(result.current.save.isSuccess).toBe(true));

    expect(save).toHaveBeenCalledWith({ date: todayLocal(), weightKg: 78.47, waistCm: null });
    await waitFor(() =>
      expect(result.current.list.data).toEqual([
        { date: todayLocal(), weightKg: 78.47, waistCm: null },
      ]),
    );
  });

  it('keeps one row when saving twice on the same day, newest first overall', async () => {
    const { result } = await setup();
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));

    await act(() =>
      result.current.save.mutateAsync({ weightKg: 80, waistCm: null, date: '2026-11-01' }),
    );
    await act(() =>
      result.current.save.mutateAsync({ weightKg: 79, waistCm: 90, date: '2026-11-02' }),
    );
    await act(() =>
      result.current.save.mutateAsync({ weightKg: 78.5, waistCm: null, date: '2026-11-02' }),
    );

    await waitFor(() =>
      expect(result.current.list.data).toEqual([
        { date: '2026-11-02', weightKg: 78.5, waistCm: null },
        { date: '2026-11-01', weightKg: 80, waistCm: null },
      ]),
    );
  });

  it('invalidates body metrics and every ML query on success', async () => {
    const { queryClient, result } = await setup();
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');

    await act(() => result.current.save.mutateAsync({ weightKg: 80, waistCm: null }));

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['body-metrics'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['ml'] });
  });

  it('does not touch the caches when the save fails', async () => {
    jest.spyOn(bodyMetricsService, 'save').mockRejectedValue(new Error('no'));
    const { queryClient, result } = await setup();
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');

    await act(() => result.current.save.mutate({ weightKg: 80, waistCm: null }));
    await waitFor(() => expect(result.current.save.isError).toBe(true));

    expect(invalidate).not.toHaveBeenCalled();
    expect(result.current.list.data).toEqual([]);
  });
});
