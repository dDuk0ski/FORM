import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { readiness } from '@/api/readiness';
import { todayLocal } from '@/lib/dates';
import type { ReadinessCheckin } from '@/types/readiness';

const READINESS_KEY = ['readiness'];

export function useTodayCheckin() {
    const date = todayLocal();
    return useQuery({
        queryKey: [...READINESS_KEY, date],
        queryFn: () => readiness.get(date),
    });
}

export function useSaveCheckin() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (checkin: Omit<ReadinessCheckin, 'date'>) => readiness.save({ ...checkin, date: todayLocal() }),
        onSuccess: (saved) => queryClient.setQueryData([...READINESS_KEY, saved.date], saved),
    });
}
