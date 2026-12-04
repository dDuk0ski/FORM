import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  BODY_METRICS_STORAGE_KEY,
  UNITS_STORAGE_KEY,
  mockBodyMetricsService as service,
} from '@/api/bodyMetrics.mock';
import { BodyMetricsError } from '@/api/bodyMetrics.types';

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('mock body metrics service', () => {
  it('starts empty: no seeded data', async () => {
    await expect(service.list()).resolves.toEqual([]);
  });

  it('saves a weigh-in and returns the saved row', async () => {
    const saved = await service.save({ date: '2026-11-20', weightKg: 78.47, waistCm: null });
    expect(saved).toEqual({ date: '2026-11-20', weightKg: 78.47, waistCm: null });
    await expect(service.list()).resolves.toEqual([saved]);
  });

  it('keeps one row per date: saving twice on the same day replaces it', async () => {
    await service.save({ date: '2026-11-20', weightKg: 80, waistCm: 90 });
    await service.save({ date: '2026-11-20', weightKg: 79.5, waistCm: null });
    await expect(service.list()).resolves.toEqual([
      { date: '2026-11-20', weightKg: 79.5, waistCm: null },
    ]);
    const stored = JSON.parse((await AsyncStorage.getItem(BODY_METRICS_STORAGE_KEY))!);
    expect(stored).toHaveLength(1);
  });

  it('lists newest date first and honours the limit', async () => {
    for (const [date, kg] of [
      ['2026-11-18', 80],
      ['2026-11-20', 79],
      ['2026-11-19', 79.5],
    ] as const) {
      await service.save({ date, weightKg: kg, waistCm: null });
    }
    const all = await service.list();
    expect(all.map((m) => m.date)).toEqual(['2026-11-20', '2026-11-19', '2026-11-18']);
    expect((await service.list(2)).map((m) => m.date)).toEqual(['2026-11-20', '2026-11-19']);
  });

  it('defaults to a limit of 30', async () => {
    for (let day = 1; day <= 31; day += 1) {
      await service.save({
        date: `2026-10-${String(day).padStart(2, '0')}`,
        weightKg: 80,
        waistCm: null,
      });
    }
    const list = await service.list();
    expect(list).toHaveLength(30);
    expect(list[0]!.date).toBe('2026-10-31');
  });

  it('two quick saves do not overwrite each other', async () => {
    await Promise.all([
      service.save({ date: '2026-11-01', weightKg: 80, waistCm: null }),
      service.save({ date: '2026-11-02', weightKg: 81, waistCm: null }),
    ]);
    await expect(service.list()).resolves.toHaveLength(2);
  });

  it('rejects a weight that is not above 0, like the table CHECK', async () => {
    await expect(service.save({ date: '2026-11-20', weightKg: 0, waistCm: null })).rejects.toThrow(
      BodyMetricsError,
    );
    await expect(
      service.save({ date: '2026-11-20', weightKg: Number.NaN, waistCm: null }),
    ).rejects.toThrow(BodyMetricsError);
  });

  it('reports unreadable storage with a safe message', async () => {
    await AsyncStorage.setItem(BODY_METRICS_STORAGE_KEY, '{not json');
    await expect(service.list()).rejects.toThrow('Your saved weigh-ins could not be read.');
    await AsyncStorage.setItem(BODY_METRICS_STORAGE_KEY, JSON.stringify([{ date: 'x' }]));
    await expect(service.list()).rejects.toThrow('Your saved weigh-ins could not be read.');
  });

  it('reads units from a device-only preference, defaulting to imperial', async () => {
    await expect(service.getUnits()).resolves.toBe('imperial');
    await AsyncStorage.setItem(UNITS_STORAGE_KEY, 'metric');
    await expect(service.getUnits()).resolves.toBe('metric');
    await AsyncStorage.setItem(UNITS_STORAGE_KEY, 'furlongs');
    await expect(service.getUnits()).resolves.toBe('imperial');
  });
});
