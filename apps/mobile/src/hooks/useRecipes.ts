import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { recipeService } from '@/api/recipes';
import type { CookRecipeRequest } from '@/types/recipe';

export const recipesQueryKey = ['recipes'] as const;

// Recipes are catalog data: they only change when the seed does.
export function useRecipes() {
  return useQuery({
    queryKey: recipesQueryKey,
    queryFn: () => recipeService.listRecipes(),
    staleTime: Infinity,
  });
}

/** One recipe out of the cached list. */
export function useRecipe(id: string | undefined) {
  const query = useRecipes();
  return { ...query, recipe: query.data?.find((recipe) => recipe.id === id) ?? null };
}

/** cook_recipe logs the meal and takes the ingredients out of the pantry in one transaction. */
export function useCookRecipe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: CookRecipeRequest) => recipeService.cookRecipe(request),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pantry'] });
      void queryClient.invalidateQueries({ queryKey: ['food-log'] });
      void queryClient.invalidateQueries({ queryKey: ['ml', 'today'] });
    },
  });
}
