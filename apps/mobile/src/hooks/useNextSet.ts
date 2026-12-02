
import { useQuery } from '@tanstack/react-query';

import { ml } from '@/api/ml';
import type { NextSetQuery } from '@/types/api';

export function useNextSet(query: NextSetQuery) {
  return useQuery({
    queryKey: ['ml', 'next-set', query.exercise_id, query.set_index ?? 1],
    queryFn: () => ml.getNextSet(query),
    enabled: Boolean(query.exercise_id),
  });
}
