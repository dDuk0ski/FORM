import { useQuery } from '@tanstack/react-query';

import { insightsService } from '@/api/insights';
import { weeklyReport } from '@/lib/insights';
import type { IsoDate } from '@/types/api';

/** The report for the 7 days ending `end` (by default yesterday: the last finished week). */
export function useWeeklyReport(end: IsoDate) {
  return useQuery({
    queryKey: ['weekly-report', end],
    queryFn: async () => weeklyReport(await insightsService.load(end), end),
    retry: false,
  });
}
