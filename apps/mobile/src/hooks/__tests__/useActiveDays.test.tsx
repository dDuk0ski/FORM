import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { foodService } from '@/api/foods';
import { activeDaysKey, useActiveDays } from '@/hooks/useActiveDays';
import { useLogFood, useRemoveLogEntry } from '@/hooks/useFoodLog';
import { buildServingLog } from '@/lib/nutrition';
import { foodsFixture } from '@/mocks/foods';
import { createWrapper } from '@/test-utils/providers';

const banana = foodsFixture.find((food) => food.id === 'f_0455')!;

const log = (id: string, day: number) =>
  buildServingLog({
    id,
    food: banana,
    serving: banana.servings[0]!,
    quantity: 1,
    loggedAt: new Date(2026, 10, day, 12).toISOString(),
    meal: 'lunch',
  });

beforeEach(async () => {
  await AsyncStorage.clear();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('useActiveDays', () => {
  it('uses the agreed query key under food-log', () => {
    expect(activeDaysKey('2026-11-01', '2026-11-28')).toEqual([
      'food-log',
      'active-days',
      '2026-11-01',
      '2026-11-28',
    ]);
  });

  it('loads active days and refreshes after a food is logged or removed', async () => {
    const spy = jest.spyOn(foodService, 'activeDays');
    const { queryClient, wrapper } = createWrapper();
    // gcTime Infinity for mutations too, so no 5-minute timer keeps Jest alive.
    queryClient.setDefaultOptions({
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    });
    const { result } = await renderHook(
      () => ({
        days: useActiveDays('2026-11-01', '2026-11-28'),
        add: useLogFood(),
        remove: useRemoveLogEntry(),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.days.data).toEqual([]));
    expect(spy).toHaveBeenCalledWith('2026-11-01', '2026-11-28');

    await act(() => result.current.add.mutateAsync(log('a', 5)));
    await waitFor(() => expect(result.current.days.data).toEqual(['2026-11-05']));

    await act(() => result.current.remove.mutateAsync('a'));
    await waitFor(() => expect(result.current.days.data).toEqual([]));
  });
});
