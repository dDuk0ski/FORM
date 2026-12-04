import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { bodyMetricsService } from '@/api/bodyMetrics';
import { todayLocal } from '@/lib/dates';
import type { IsoDate } from '@/types/api';
import type { BodyMetric } from '@/types/bodyMetrics';

export const BODY_METRICS_KEY = ['body-metrics'] as const;
export const UNITS_KEY = ['profile-units'] as const;
// Every ML query (useToday uses ['ml', 'today', ...]). Today's targets can depend on weight.
const ML_ROOT = ['ml'] as const;

/** The most recent weigh-ins (up to 30), newest first. */
export function useBodyMetrics() {
  return useQuery({
    queryKey: BODY_METRICS_KEY,
    queryFn: () => bodyMetricsService.list(),
    retry: false,
  });
}

/** The person's units ('metric' or 'imperial'). */
export function useUnits() {
  return useQuery({
    queryKey: UNITS_KEY,
    queryFn: () => bodyMetricsService.getUnits(),
    retry: false,
  });
}

export type WeighInInput = {
  weightKg: number;
  waistCm: number | null;
  /** Defaults to the device's local day at the moment of saving. */
  date?: IsoDate;
};

/**
 * Save today's weigh-in (one per day; saving again replaces it). On success the cached list
 * is updated at once, then the list and every ML query are invalidated.
 */
export function useSaveWeighIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ weightKg, waistCm, date }: WeighInInput) =>
      bodyMetricsService.save({ date: date ?? todayLocal(), weightKg, waistCm }),
    onSuccess: (saved) => {
      queryClient.setQueryData<BodyMetric[]>(BODY_METRICS_KEY, (current) =>
        current === undefined
          ? undefined
          : [...current.filter((row) => row.date !== saved.date), saved].sort((a, b) =>
              b.date.localeCompare(a.date),
            ),
      );
      void queryClient.invalidateQueries({ queryKey: BODY_METRICS_KEY });
      void queryClient.invalidateQueries({ queryKey: ML_ROOT });
    },
  });
}
