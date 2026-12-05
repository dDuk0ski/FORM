import { useMemo } from 'react';

import { usePantry } from '@/hooks/usePantry';
import { useRecipes } from '@/hooks/useRecipes';
import { useToday } from '@/hooks/useToday';
import { quickRecipes, type QuickRecipe } from '@/lib/today';

export const QUICK_RECIPE_LIMIT = 3;

/**
 * The Quick recipes picks, shared by Today and the Quick Recipe sheet so both show the same
 * three: recipes the pantry covers whose serving fits the calories left.
 */
export function useQuickRecipes(): {
  picks: QuickRecipe[];
  kcalLeft: number | null;
  isPending: boolean;
} {
  const today = useToday();
  const pantry = usePantry();
  const recipes = useRecipes();
  const kcalLeft = today.data?.remaining.kcal ?? null;
  const picks = useMemo(
    () =>
      kcalLeft === null
        ? []
        : quickRecipes(recipes.data ?? [], pantry.data ?? [], kcalLeft, QUICK_RECIPE_LIMIT),
    [recipes.data, pantry.data, kcalLeft],
  );
  return {
    picks,
    kcalLeft,
    isPending: today.isPending || pantry.isPending || recipes.isPending,
  };
}
