import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { IsoDate } from '@/types/api';

// Water for the Today tile. There is no water column in the schema, so this stays on the
// device: millilitres per local day. Grams-only applies to food; water is a volume.
const STORAGE_KEY = 'form.water.v1';
const waterKey = (date: IsoDate) => ['water', date] as const;

export const WATER_GOAL_ML = 2500;
export const WATER_STEP_ML = 250;

async function readAll(): Promise<Record<IsoDate, number>> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<IsoDate, number>;
  } catch {
    return {};
  }
}

export function useWater(date: IsoDate) {
  return useQuery({
    queryKey: waterKey(date),
    queryFn: async () => (await readAll())[date] ?? 0,
  });
}

/** Set the day's total, in ml (never below 0). */
export function useSetWater(date: IsoDate) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (ml: number) => {
      const all = await readAll();
      all[date] = Math.max(0, Math.round(ml));
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(all));
      return all[date];
    },
    // Optimistic: the segments fill under the finger, not after the write.
    onMutate: (ml: number) => queryClient.setQueryData(waterKey(date), Math.max(0, ml)),
    onSuccess: (ml) => queryClient.setQueryData(waterKey(date), ml),
  });
}
