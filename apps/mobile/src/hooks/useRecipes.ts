import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { recipeService } from '@/api/recipes';
import type { CookRecipeRequest, EatLeftoversRequest } from '@/types/recipe';

export const recipesQueryKey = ['recipes'] as const;
export const recipeLogsQueryKey = ['recipe-logs'] as const;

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

/** Cooking history, newest first. */
export function useRecipeLogs(limit?: number) {
  return useQuery({
    queryKey: [...recipeLogsQueryKey, limit ?? 'all'],
    queryFn: () => recipeService.listRecipeLogs(limit),
  });
}

// Cooking and eating leftovers change the pantry, the food log, today's totals and history.
function refreshAfterEating(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ['pantry'] });
  void queryClient.invalidateQueries({ queryKey: ['food-log'] });
  void queryClient.invalidateQueries({ queryKey: ['ml', 'today'] });
  void queryClient.invalidateQueries({ queryKey: recipeLogsQueryKey });
}

/** log_cooked_recipe: the whole batch leaves the pantry, the rest becomes leftovers. */
export function useCookRecipe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: CookRecipeRequest) => recipeService.cookRecipe(request),
    onSuccess: () => refreshAfterEating(queryClient),
  });
}

export function useEatLeftovers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: EatLeftoversRequest) => recipeService.eatLeftovers(request),
    onSuccess: () => refreshAfterEating(queryClient),
  });
}

/** undo_cooked_recipe: the "Undo" on the recipe screen right after Eat this. */
export function useUndoCook() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (recipeLogId: string) => recipeService.undoCook(recipeLogId),
    onSuccess: () => refreshAfterEating(queryClient),
  });
}
