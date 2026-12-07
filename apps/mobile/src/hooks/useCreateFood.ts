import { useMutation, useQueryClient } from '@tanstack/react-query';

import { foodService } from '@/api/foods';
import type { NewUserFood } from '@/lib/foodEntry';
import type { Food } from '@/types/food';

import { foodDetailKey } from './useFoodSearch';

/**
 * Save a food the person made. The saved food goes straight into the food-detail cache (so
 * logging it opens without a reload) and searches are refetched so it shows up in them.
 */
export function useCreateFood() {
  const queryClient = useQueryClient();
  return useMutation<Food, Error, NewUserFood>({
    mutationFn: (food) => foodService.createFood(food),
    onSuccess: (food) => {
      queryClient.setQueryData(foodDetailKey(food.id), food);
      void queryClient.invalidateQueries({ queryKey: ['foods', 'search'] });
    },
  });
}
