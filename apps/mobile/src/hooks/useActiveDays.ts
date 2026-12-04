import { useQuery } from '@tanstack/react-query';

import { foodService } from '@/api/foods';
import type { IsoDate } from '@/types/api';

/**
 * Under ['food-log'], so the invalidation in useFoodLog.ts (refreshDerivedQueries, after every
 * log or remove) refreshes it too.
 */
export const activeDaysKey = (from: IsoDate, to: IsoDate) =>
  ['food-log', 'active-days', from, to] as const;

/** Local days from `from` to `to` (inclusive) with at least one food log entry. */
export function useActiveDays(from: IsoDate, to: IsoDate) {
  return useQuery({
    queryKey: activeDaysKey(from, to),
    queryFn: () => foodService.activeDays(from, to),
    retry: false,
  });
}
