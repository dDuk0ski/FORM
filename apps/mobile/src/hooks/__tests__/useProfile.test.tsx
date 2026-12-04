import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { ProfileError, profileService } from '@/api/profile';
import { mockSetup } from '@/api/setup.mock';
import { BODY_METRICS_KEY, UNITS_KEY, useUnits } from '@/hooks/useBodyMetrics';
import { PROFILE_KEY, useProfile, useUpdateProfile } from '@/hooks/useProfile';
import { createWrapper } from '@/test-utils/providers';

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
    () => ({ profile: useProfile(), units: useUnits(), update: useUpdateProfile() }),
    { wrapper },
  );
  return { queryClient, ...hook };
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.spyOn(mockSetup, 'get').mockResolvedValue({});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('useProfile / useUpdateProfile', () => {
  it('reads goal, units and height under ["profile"]', async () => {
    const { result } = await setup();
    await waitFor(() => expect(result.current.profile.isSuccess).toBe(true));
    expect(result.current.profile.data).toEqual({
      goal: 'maintain',
      units: 'imperial',
      heightCm: null,
    });
    expect(PROFILE_KEY).toEqual(['profile']);
  });

  it('a units change shows in useUnits at once and invalidates units and weigh-ins', async () => {
    const { result, queryClient } = await setup();
    await waitFor(() => expect(result.current.units.data).toBe('imperial'));
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');

    await act(async () => {
      await result.current.update.mutateAsync({ units: 'metric' });
    });

    expect(queryClient.getQueryData(UNITS_KEY)).toBe('metric');
    await waitFor(() => expect(result.current.units.data).toBe('metric'));
    const keys = invalidate.mock.calls.map(([filters]) => filters?.queryKey);
    expect(keys).toEqual(expect.arrayContaining([PROFILE_KEY, UNITS_KEY, BODY_METRICS_KEY]));
    // No goal in the save: targets did not change, so ML is left alone.
    expect(keys).not.toContainEqual(['ml']);
  });

  it('a goal change invalidates every ML query so targets refetch', async () => {
    const { result, queryClient } = await setup();
    await waitFor(() => expect(result.current.profile.isSuccess).toBe(true));
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');

    await act(async () => {
      await result.current.update.mutateAsync({ goal: 'lose' });
    });

    expect(queryClient.getQueryData(PROFILE_KEY)).toMatchObject({ goal: 'lose' });
    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toContainEqual(['ml']);
  });

  it('a failed save keeps the cached profile and exposes the safe error', async () => {
    const { result, queryClient } = await setup();
    await waitFor(() => expect(result.current.profile.isSuccess).toBe(true));
    jest
      .spyOn(profileService, 'update')
      .mockRejectedValue(new ProfileError('request_failed', 'Your profile could not be saved.'));

    await act(async () => {
      await result.current.update.mutateAsync({ goal: 'gain' }).catch(() => undefined);
    });

    await waitFor(() => expect(result.current.update.isError).toBe(true));
    expect(result.current.update.error?.message).toBe('Your profile could not be saved.');
    expect(queryClient.getQueryData(PROFILE_KEY)).toMatchObject({ goal: 'maintain' });
  });
});
