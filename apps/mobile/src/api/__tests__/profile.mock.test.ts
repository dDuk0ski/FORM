import AsyncStorage from '@react-native-async-storage/async-storage';

import { mockBodyMetricsService, UNITS_STORAGE_KEY } from '@/api/bodyMetrics.mock';
import { PROFILE_GOAL_STORAGE_KEY, mockProfileService as service } from '@/api/profile.mock';
import { ProfileError, type ProfileUpdate } from '@/api/profile.types';
import { mockSetup } from '@/api/setup.mock';

beforeEach(async () => {
  await AsyncStorage.clear();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('mock profile service', () => {
  it('defaults to goal maintain, imperial units and an unknown (null) height', async () => {
    jest.spyOn(mockSetup, 'get').mockResolvedValue({});
    await expect(service.get()).resolves.toEqual({
      goal: 'maintain',
      units: 'imperial',
      heightCm: null,
    });
  });

  it('falls back to the goal and height from this session’s setup', async () => {
    jest.spyOn(mockSetup, 'get').mockResolvedValue({
      bodyStats: { heightFeet: 5, heightInches: 10, weight: 170, activity: 'light', goal: 'lose' },
    });
    await expect(service.get()).resolves.toEqual({
      goal: 'lose',
      units: 'imperial',
      heightCm: 177.8,
    });
  });

  it('saves the goal and units on this device and returns the whole profile', async () => {
    jest.spyOn(mockSetup, 'get').mockResolvedValue({});
    await expect(service.update({ goal: 'gain' })).resolves.toEqual({
      goal: 'gain',
      units: 'imperial',
      heightCm: null,
    });
    await expect(service.update({ units: 'metric' })).resolves.toEqual({
      goal: 'gain',
      units: 'metric',
      heightCm: null,
    });
    await expect(AsyncStorage.getItem(PROFILE_GOAL_STORAGE_KEY)).resolves.toBe('gain');
  });

  it('a saved goal wins over the setup session', async () => {
    jest.spyOn(mockSetup, 'get').mockResolvedValue({
      bodyStats: { heightFeet: 6, heightInches: 0, weight: 200, activity: 'active', goal: 'lose' },
    });
    await service.update({ goal: 'maintain' });
    await expect(service.get()).resolves.toMatchObject({ goal: 'maintain' });
  });

  it('writes units where the weigh-in service reads them: one source for useUnits', async () => {
    await service.update({ units: 'metric' });
    await expect(AsyncStorage.getItem(UNITS_STORAGE_KEY)).resolves.toBe('metric');
    await expect(mockBodyMetricsService.getUnits()).resolves.toBe('metric');
    await service.update({ units: 'imperial' });
    await expect(mockBodyMetricsService.getUnits()).resolves.toBe('imperial');
  });

  it('ignores unknown stored values', async () => {
    jest.spyOn(mockSetup, 'get').mockResolvedValue({});
    await AsyncStorage.setItem(PROFILE_GOAL_STORAGE_KEY, 'bulk');
    await AsyncStorage.setItem(UNITS_STORAGE_KEY, 'furlongs');
    await expect(service.get()).resolves.toEqual({
      goal: 'maintain',
      units: 'imperial',
      heightCm: null,
    });
  });

  it('refuses values outside the CHECK constraints and stores nothing', async () => {
    await expect(service.update({ goal: 'bulk' } as unknown as ProfileUpdate)).rejects.toThrow(
      ProfileError,
    );
    await expect(service.update({ units: 'furlongs' } as unknown as ProfileUpdate)).rejects.toThrow(
      'Those units are not one of the options.',
    );
    await expect(AsyncStorage.getItem(PROFILE_GOAL_STORAGE_KEY)).resolves.toBeNull();
    await expect(AsyncStorage.getItem(UNITS_STORAGE_KEY)).resolves.toBeNull();
  });

  it('reports a storage failure with a safe message', async () => {
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValue(new Error('raw disk error'));
    await expect(service.update({ goal: 'lose' })).rejects.toThrow(
      'Your profile could not be saved.',
    );
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValue(new Error('raw disk error'));
    await expect(service.get()).rejects.toThrow('Your profile could not be loaded.');
  });
});
