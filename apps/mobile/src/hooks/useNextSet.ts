import { useQuery } from '@tanstack/react-query';

import { ml } from '@/api/ml';
import type { ExerciseId } from '@/types/api';

// use progression model. sample data in mock mode
export function useNextSet(exerciseId: ExerciseId | undefined, setIndex: number) {
    return useQuery({
        queryKey: ['next-set', exerciseId, setIndex],
        queryFn: () => ml.getNextSet({ exercise_id: exerciseId ?? '', set_index: setIndex }),
        enabled: Boolean(exerciseId),
        retry: false,
        staleTime: 5 * 60_000,
    });
}
