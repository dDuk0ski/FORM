import { useQuery } from '@tanstack/react-query';

import { exercises } from '@/api/exercises';
import type { ExerciseId } from '@/types/api';

const MIN_QUERY_LENGTH = 2;

// the catalog never changes while the app runs, so cache it for a long time
const STALE_TIME = 30 * 60_000;

export function useExerciseSearch(query: string) {
    const q = query.trim().toLowerCase();
    return useQuery({
        queryKey: ['exercises', 'search', q],
        queryFn: () => exercises.search(q),
        enabled: q.length >= MIN_QUERY_LENGTH,
        staleTime: STALE_TIME,
    });
}

export function useExercise(id: ExerciseId | undefined) {
    return useQuery({
        queryKey: ['exercises', 'detail', id],
        queryFn: () => exercises.get(id ?? ''),
        enabled: Boolean(id),
        staleTime: STALE_TIME,
    });
}
