import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { profileService, type Profile, type ProfileUpdate } from '@/api/profile';
import type { Units } from '@/types/bodyMetrics';

import { BODY_METRICS_KEY, UNITS_KEY } from './useBodyMetrics';

export const PROFILE_KEY = ['profile'] as const;
// Every ML query (useToday uses ['ml', 'today', ...]). A goal change makes the backend
// recompute calorie and macro targets, so Today and the food screens refetch.
const ML_ROOT = ['ml'] as const;

/** The person's goal, units and height. */
export function useProfile() {
  return useQuery({
    queryKey: PROFILE_KEY,
    queryFn: () => profileService.get(),
    retry: false,
  });
}

/**
 * Save the goal and / or units. On success the profile and units caches are updated at once,
 * so Weigh in and Progress switch units immediately; then the profile, units and weigh-in
 * queries are invalidated, and every ML query too when the goal was part of the save.
 */
export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: ProfileUpdate) => profileService.update(patch),
    onSuccess: (saved, patch) => {
      queryClient.setQueryData<Profile>(PROFILE_KEY, saved);
      queryClient.setQueryData<Units>(UNITS_KEY, saved.units);
      void queryClient.invalidateQueries({ queryKey: PROFILE_KEY });
      void queryClient.invalidateQueries({ queryKey: UNITS_KEY });
      void queryClient.invalidateQueries({ queryKey: BODY_METRICS_KEY });
      if (patch.goal !== undefined) {
        void queryClient.invalidateQueries({ queryKey: ML_ROOT });
      }
    },
  });
}
