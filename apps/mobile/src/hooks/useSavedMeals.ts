import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { foodService } from '@/api/foods';
import { savedMealService } from '@/api/savedMeals';
import { nowUtcIso } from '@/lib/dates';
import { newEntryId } from '@/lib/nutrition';
import { buildSavedMealLogs, mealSlotFor } from '@/lib/savedMeals';
import type { FoodLogEntry, MealType } from '@/types/food';
import type { SavedMeal, SavedMealInput } from '@/types/savedMeal';

import { refreshDerivedQueries } from './useFoodLog';

export const SAVED_MEALS_KEY = ['saved-meals'] as const;

/** The person's saved meals (not archived), oldest first. */
export function useSavedMeals() {
  return useQuery({
    queryKey: SAVED_MEALS_KEY,
    queryFn: () => savedMealService.list(),
    staleTime: 60_000,
    retry: false,
  });
}

/** Create or edit a saved meal (name, default meal, the whole list of foods). */
export function useSaveSavedMeal() {
  const queryClient = useQueryClient();
  return useMutation<void, Error, SavedMealInput>({
    mutationFn: (input) => savedMealService.save(input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: SAVED_MEALS_KEY }),
  });
}

/** Archive: gone from every list; logs already made from it stay. */
export function useArchiveSavedMeal() {
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: (id) => savedMealService.archive(id),
    onSuccess: (_result, id) => {
      queryClient.setQueryData<SavedMeal[]>(SAVED_MEALS_KEY, (current) =>
        current?.filter((meal) => meal.id !== id),
      );
      void queryClient.invalidateQueries({ queryKey: SAVED_MEALS_KEY });
    },
  });
}

/**
 * Log a saved meal now: one entry per food, all in one write, at `meal` or the saved meal's
 * own slot (else the one for the time of day). Each item comes out of the pantry like any
 * logged food.
 */
export function useLogSavedMeal() {
  const queryClient = useQueryClient();
  return useMutation<FoodLogEntry[], Error, { saved: SavedMeal; meal?: MealType }>({
    mutationFn: ({ saved, meal }) =>
      foodService.addLogEntries(
        buildSavedMealLogs(saved, meal ?? mealSlotFor(saved), nowUtcIso(), newEntryId),
      ),
    onSuccess: () => refreshDerivedQueries(queryClient),
  });
}
