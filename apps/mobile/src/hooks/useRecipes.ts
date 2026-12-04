import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { recipeService } from '@/api/recipes';
import type { CookRecipeRequest } from '@/types/recipe';

export const recipesQueryKey = ['recipes'] as const;

export function useRecipes() {
  return useQuery({
    queryKey: recipesQueryKey,
    queryFn: () => recipeService.listRecipes(),
  });
}

export function useCookRecipe() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: CookRecipeRequest) =>
      recipeService.cookRecipe(request),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: recipesQueryKey }),
        queryClient.invalidateQueries({ queryKey: ['pantry'] }),
        queryClient.invalidateQueries({ queryKey: ['ml', 'today'] }),
      ]);
    },
  });
}
