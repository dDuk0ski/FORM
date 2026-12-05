import { useQuery } from '@tanstack/react-query';

import { nutrientService } from '@/api/nutrients';
import type { IsoDate } from '@/types/api';

/** Under ['food-log'], so logging or removing food refreshes it. */
export function useDailyNutrients(date: IsoDate) {
  return useQuery({
    queryKey: ['food-log', 'nutrients', date],
    queryFn: () => nutrientService.daily(date),
    retry: false,
  });
}
