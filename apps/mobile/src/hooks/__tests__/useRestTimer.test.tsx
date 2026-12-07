import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';

import { clearRestTimer, restoreRest, setRest, useRest, useRestTimerRoot } from '@/hooks/useRestTimer';
import { haptics } from '@/lib/haptics';

jest.mock('@/lib/haptics', () => ({ haptics: { success: jest.fn() } }));

const rest = { startedAt: 1_000, seconds: 90, workoutId: 'w1' };

afterEach(async () => {
  await act(() => clearRestTimer());
  jest.useRealTimers();
  jest.mocked(haptics.success).mockClear();
});

it('shares the rest with every reader and keeps a copy on the device', async () => {
  const a = await renderHook(() => useRest());
  const b = await renderHook(() => useRest());
  await act(() => setRest(rest));
  expect(a.result.current).toEqual(rest);
  expect(b.result.current).toEqual(rest);
  await act(async () => undefined);
  expect(JSON.parse((await AsyncStorage.getItem('form.rest-timer'))!)).toEqual(rest);
});

it('clears on sign out, from memory and the device', async () => {
  const { result } = await renderHook(() => useRest());
  await act(() => setRest(rest));
  await act(() => clearRestTimer());
  expect(result.current).toBeNull();
  expect(await AsyncStorage.getItem('form.rest-timer')).toBeNull();
});

it('restores a saved rest, but never over a newer one', async () => {
  await AsyncStorage.setItem('form.rest-timer', JSON.stringify(rest));
  const { result } = await renderHook(() => useRest());
  await act(() => restoreRest());
  expect(result.current).toEqual(rest);

  const newer = { ...rest, startedAt: 5_000 };
  await act(() => setRest(newer));
  await AsyncStorage.setItem('form.rest-timer', JSON.stringify(rest));
  await act(() => restoreRest());
  expect(result.current).toEqual(newer);
});

it('ignores a broken saved copy', async () => {
  await AsyncStorage.setItem('form.rest-timer', '{not json');
  const { result } = await renderHook(() => useRest());
  await act(() => restoreRest());
  expect(result.current).toBeNull();
});

it('buzzes once when the rest is up', async () => {
  jest.useFakeTimers({ now: 10_000 });
  await renderHook(() => useRestTimerRoot());
  await act(() => setRest({ startedAt: 10_000, seconds: 60, workoutId: 'w1' }));
  await act(() => jest.advanceTimersByTime(59_000));
  expect(haptics.success).not.toHaveBeenCalled();
  await act(() => jest.advanceTimersByTime(2_000));
  expect(haptics.success).toHaveBeenCalledTimes(1);
  await act(() => jest.advanceTimersByTime(60_000));
  expect(haptics.success).toHaveBeenCalledTimes(1);
});
