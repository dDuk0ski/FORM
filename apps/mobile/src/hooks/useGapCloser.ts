
import { useMutation } from '@tanstack/react-query';

import { ml } from '@/api/ml';
import type { GapCloserRequest } from '@/types/api';

export function useGapCloser() {
  return useMutation({
    mutationFn: (request: GapCloserRequest) => ml.gapCloser(request),
  });
}
