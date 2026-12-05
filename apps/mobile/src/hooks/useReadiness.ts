import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { ml } from '@/api/ml';
import { readiness } from '@/api/readiness';
import { todayLocal } from '@/lib/dates';
import type { ReadinessCheckin } from '@/types/readiness';

const READINESS_KEY = ['readiness'];
const SCORE_KEY = ['ml', 'readiness'];

export function useTodayCheckin() {
    const date = todayLocal();
    return useQuery({
        queryKey: [...READINESS_KEY, date],
        queryFn: () => readiness.get(date),
    });
}

// today's score and advice from the model
export function useReadinessScore() {
    const date = todayLocal();
    return useQuery({
        queryKey: [...SCORE_KEY, date],
        queryFn: () => ml.getReadiness({ date }),
        retry: false,
    });
}

export function useSaveCheckin() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (checkin: Omit<ReadinessCheckin, 'date'>) => readiness.save({ ...checkin, date: todayLocal() }),
        onSuccess: (saved) => {
            queryClient.setQueryData([...READINESS_KEY, saved.date], saved);
            void queryClient.invalidateQueries({ queryKey: SCORE_KEY });
            void queryClient.invalidateQueries({ queryKey: ['ml', 'today'] });
        },
    });
}
