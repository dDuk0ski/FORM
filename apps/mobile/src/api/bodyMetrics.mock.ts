import AsyncStorage from '@react-native-async-storage/async-storage';

import { DEFAULT_UNITS, type BodyMetric, type Units } from '@/types/bodyMetrics';

import { BodyMetricsError, type BodyMetricsService } from './bodyMetrics.types';

// Mock implementation of BodyMetricsService: weigh-ins persisted ON THIS DEVICE ONLY in
// AsyncStorage. They survive closing and reopening the app, but they are not saved to the
// user's account and are not shared across devices. It is NOT production persistence.
// No sample data is seeded: the list starts empty.
//
// It behaves like public.body_metrics so the screen does not change when the real service
// replaces it: one row per date (saving the same date again replaces it), weight in kg above
// 0, waist in cm or null.

const MOCK_DELAY_MS = 300;
export const BODY_METRICS_STORAGE_KEY = 'form.mock.body_metrics.v1';
/** A device-only stand-in for profiles.units. Written by the Profile tab (profile.mock.ts). */
export const UNITS_STORAGE_KEY = 'form.mock.units.v1';

function delay(): Promise<void> {
  // No artificial latency under Jest.
  if (process.env.NODE_ENV === 'test') {
    return Promise.resolve();
  }
  return new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isBodyMetric(value: unknown): value is BodyMetric {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const row = value as Partial<BodyMetric>;
  return (
    typeof row.date === 'string' &&
    DATE_PATTERN.test(row.date) &&
    typeof row.weightKg === 'number' &&
    Number.isFinite(row.weightKg) &&
    row.weightKg > 0 &&
    (row.waistCm === null || (typeof row.waistCm === 'number' && Number.isFinite(row.waistCm)))
  );
}

const CORRUPT = 'Your saved weigh-ins could not be read.';

async function readAll(): Promise<BodyMetric[]> {
  const raw = await AsyncStorage.getItem(BODY_METRICS_STORAGE_KEY);
  if (raw === null) {
    return [];
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new BodyMetricsError('corrupt', CORRUPT);
  }
  if (!Array.isArray(parsed) || !parsed.every(isBodyMetric)) {
    throw new BodyMetricsError('corrupt', CORRUPT);
  }
  return parsed;
}

function newestFirst(a: BodyMetric, b: BodyMetric): number {
  return b.date.localeCompare(a.date);
}

// Read-modify-write calls run one at a time so two quick taps cannot overwrite each other.
let writeQueue: Promise<unknown> = Promise.resolve();
function serialized<T>(task: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(task);
  writeQueue = run.catch(() => undefined);
  return run;
}

export const mockBodyMetricsService: BodyMetricsService = {
  async list(limit = 30): Promise<BodyMetric[]> {
    await delay();
    const rows = await readAll();
    return [...rows].sort(newestFirst).slice(0, Math.max(0, limit));
  },

  async save(metric: BodyMetric): Promise<BodyMetric> {
    await delay();
    const row: BodyMetric = {
      date: metric.date,
      weightKg: metric.weightKg,
      waistCm: metric.waistCm,
    };
    // The same rule as the table's CHECK (weight_kg > 0).
    if (!isBodyMetric(row)) {
      throw new BodyMetricsError('invalid', 'That weigh-in could not be saved.');
    }
    return serialized(async () => {
      const rows = await readAll();
      const others = rows.filter((existing) => existing.date !== row.date);
      await AsyncStorage.setItem(BODY_METRICS_STORAGE_KEY, JSON.stringify([...others, row]));
      return row;
    });
  },

  async getUnits(): Promise<Units> {
    const stored = await AsyncStorage.getItem(UNITS_STORAGE_KEY);
    return stored === 'metric' || stored === 'imperial' ? stored : DEFAULT_UNITS;
  },
};
