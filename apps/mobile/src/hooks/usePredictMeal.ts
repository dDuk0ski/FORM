
import { useQuery } from '@tanstack/react-query';

import { ml } from '@/api/ml';
import type { PredictMealRequest } from '@/types/api';

export function usePredictMeal(request: PredictMealRequest) {
  return useQuery({
    queryKey: ['ml', 'predict-meal', request.at, request.limit],
    queryFn: () => ml.predictMeal(request),
    enabled: Boolean(request.at) && request.limit > 0,
  });
}
