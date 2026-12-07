import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

/** A recipe being cooked right now, so leaving cooking mode does not lose the place. */
export interface CookingSession {
  recipe_id: string;
  recipe_name: string;
  /** Zero-based step the cook is on. */
  step: number;
  steps_total: number;
  servings_made: number;
  started_at: string;
}

const STORAGE_KEY = 'form.cooking-session';
const QUERY_KEY = ['cooking-session'] as const;

async function read(): Promise<CookingSession | null> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as CookingSession;
  } catch {
    return null;
  }
}

/** Forget the session on this device: a new account must not inherit someone's cook. */
export async function clearCookingSession(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}

/** The saved session, or null. Kept on the device only: it is UI state, not a log. */
export function useCookingSession() {
  return useQuery({ queryKey: QUERY_KEY, queryFn: read });
}

export function useSaveCookingSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (session: CookingSession | null) => {
      if (session) {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(session));
      } else {
        await AsyncStorage.removeItem(STORAGE_KEY);
      }
      return session;
    },
    onSuccess: (session) => queryClient.setQueryData(QUERY_KEY, session),
  });
}
