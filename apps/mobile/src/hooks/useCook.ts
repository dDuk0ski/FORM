import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { cookService } from '@/api/cook';
import type { PantryItemId } from '@/types/api';
import type { CookPantryItem } from '@/types/cook';

// Cook data for the screens, one hook per thing. Same pattern as useFoodLog.ts: screens call
// these hooks and never the service directly.

export const COOK_PANTRY_QUERY = ['cook', 'pantry'] as const;
export const COOK_HIVE_QUERY = ['cook', 'hive'] as const;

/** Everything in the pantry. */
export function useCookPantry() {
  return useQuery({ queryKey: COOK_PANTRY_QUERY, queryFn: () => cookService.listPantry() });
}

/** Ids of the foods picked for the hive. */
export function useHive() {
  return useQuery({ queryKey: COOK_HIVE_QUERY, queryFn: () => cookService.getHive() });
}

/**
 * The hive as pantry items, in the order they were picked. Ids that are no longer in the
 * pantry (e.g. all used up) are left out.
 */
export function useHiveItems() {
  const pantry = useCookPantry();
  const hive = useHive();
  const items = useMemo(() => {
    const byId = new Map((pantry.data ?? []).map((item) => [item.id, item]));
    return (hive.data ?? [])
      .map((id) => byId.get(id))
      .filter((item): item is CookPantryItem => item !== undefined);
  }, [pantry.data, hive.data]);
  return {
    items,
    isLoading: pantry.isLoading || hive.isLoading,
    error: pantry.error ?? hive.error,
  };
}

/**
 * Replace the hive. When the save finishes, the saved ids go straight into the hive query, so
 * every screen showing the hive updates without reloading.
 */
export function useSetHive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: PantryItemId[]) => cookService.setHive(ids),
    onSuccess: (saved) => {
      queryClient.setQueryData(COOK_HIVE_QUERY, saved);
    },
  });
}
