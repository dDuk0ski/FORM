import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { exercises } from '@/api/exercises';
import { EXERCISE_PAGE_SIZE } from '@/lib/training';
import type { ExerciseId } from '@/types/api';
import type { ExerciseFilter } from '@/types/exercise';

// the catalog never changes while the app runs, so cache it for a long time
const STALE_TIME = 30 * 60_000;

// loads the next page as the list scrolls
export function useExerciseBrowse(filter: ExerciseFilter) {
    const query = filter.query.trim().toLowerCase();
    return useInfiniteQuery({
        queryKey: ['exercises', 'browse', query, filter.group],
        queryFn: ({ pageParam }) => exercises.browse({ query, group: filter.group }, pageParam),
        initialPageParam: 0,
        getNextPageParam: (last, pages) => {
            const loaded = pages.length * EXERCISE_PAGE_SIZE;
            return loaded < last.total ? loaded : undefined;
        },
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
