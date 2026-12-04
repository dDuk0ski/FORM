import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { trainingPreferences } from '@/api/trainingPreferences';
import type { TrainingPreferences } from '@/types/trainingPreferences';

const PREFS_KEY = ['training-preferences'];

// data is null until fitness onboarding is done, so the train tab can use it as the gate
export function useTrainingPreferences() {
    return useQuery({
        queryKey: PREFS_KEY,
        queryFn: () => trainingPreferences.get(),
    });
}

export function useSaveTrainingPreferences() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (prefs: TrainingPreferences) => trainingPreferences.save(prefs),
        onSuccess: (saved) => queryClient.setQueryData(PREFS_KEY, saved),
    });
}
