import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { pantryService } from '@/api/pantry';
import type { NewPantryItem, UpdatePantryItem } from '@/types/pantry';

export const pantryQueryKey = ['pantry'] as const;

export function usePantry() {
  return useQuery({
    queryKey: pantryQueryKey,
    queryFn: () => pantryService.listItems(),
  });
}

export function useAddPantryItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (item: NewPantryItem) => pantryService.addItem(item),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: pantryQueryKey }),
  });
}

export function useUpdatePantryItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      updates,
    }: {
      id: string;
      updates: UpdatePantryItem;
    }) => pantryService.updateItem(id, updates),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: pantryQueryKey }),
  });
}

export function useDeletePantryItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => pantryService.deleteItem(id),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: pantryQueryKey }),
  });
}
