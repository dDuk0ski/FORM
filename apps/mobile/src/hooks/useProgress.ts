import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { BODY_METRICS_DATA_SOURCE, BodyMetricsError, bodyMetricsService } from '@/api/bodyMetrics';
import { insightsService } from '@/api/insights';
import { addDays, todayLocal } from '@/lib/dates';
import { sampleWeighIns } from '@/lib/sampleHistory';
import type { IsoDate } from '@/types/api';

import { BODY_METRICS_KEY } from './useBodyMetrics';

/** Enough rows for the Year view at one weigh-in a day. */
export const HISTORY_LIMIT = 366;

/**
 * Under ['body-metrics'], so saving a weigh-in (useSaveWeighIn) refreshes it.
 * useBodyMetrics keeps its 30 rows; the Progress screen needs a year.
 */
export const WEIGH_IN_HISTORY_KEY = [...BODY_METRICS_KEY, 'history', HISTORY_LIMIT] as const;

/** Up to a year of weigh-ins (366 rows), newest first. */
export function useWeighInHistory() {
  return useQuery({
    queryKey: WEIGH_IN_HISTORY_KEY,
    queryFn: () => bodyMetricsService.list(HISTORY_LIMIT),
    retry: false,
  });
}

/** Rows read to find dates that already have a weigh-in, so none is ever overwritten. */
const EXISTING_LIMIT = 100_000;

/**
 * Mock mode only: write 30 days of made-up weigh-ins to this device. Dates that already have
 * a weigh-in are skipped, so a real one is never replaced. In real mode it refuses and
 * writes nothing. Resolves to how many sample rows were written.
 */
export function useLoadSampleHistory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<number> => {
      if (BODY_METRICS_DATA_SOURCE !== 'mock') {
        throw new BodyMetricsError('not_available', 'Sample history is only for sample mode.');
      }
      const existing = new Set(
        (await bodyMetricsService.list(EXISTING_LIMIT)).map((row) => row.date),
      );
      const rows = sampleWeighIns(todayLocal()).filter((row) => !existing.has(row.date));
      // The mock saves one at a time, so these cannot overwrite each other.
      await Promise.all(rows.map((row) => bodyMetricsService.save(row)));
      return rows.length;
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: BODY_METRICS_KEY });
    },
  });
}

/** How far back Progress reads training: enough for a month-on-month change and a sparkline. */
export const TRAINING_HISTORY_DAYS = 90;

/**
 * Logged working sets for the last 90 days, ending `today`. Under ['workouts'], so logging or
 * removing a set (useWorkouts invalidates ['workouts']) refreshes Progress too.
 */
export function useTrainingHistory(today: IsoDate) {
  const from = addDays(today, -(TRAINING_HISTORY_DAYS - 1));
  return useQuery({
    queryKey: ['workouts', 'history', from, today],
    queryFn: () => insightsService.training(from, today),
    retry: false,
  });
}
