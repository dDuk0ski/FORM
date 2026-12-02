
import { useQuery } from '@tanstack/react-query';

import { ml } from '@/api/ml';
import type { ReadinessQuery } from '@/types/api';

export function useReadiness(query: ReadinessQuery = {}) {
  return useQuery({
    queryKey: ['ml', 'readiness', query.date ?? 'local'],
    queryFn: () => ml.getReadiness(query),
  });
}
