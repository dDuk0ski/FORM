import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

import { haptics } from '@/lib/haptics';

/** The rest after a set. Lives above every screen so it keeps running outside the logger. */
export interface Rest {
  /** When the rest started (ms since epoch) and how long it should be. */
  startedAt: number;
  seconds: number;
  /** The workout it belongs to, so a rest from another workout is never shown. */
  workoutId: string;
}

const STORAGE_KEY = 'form.rest-timer';

// a tiny store: one value, the components reading it, and a copy on the device so a restart
// mid-rest picks the clock back up
let current: Rest | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getRest = () => current;

/** Start, change or (with null) end the rest. */
export function setRest(rest: Rest | null): void {
  current = rest;
  emit();
  const write = rest ? AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(rest)) : AsyncStorage.removeItem(STORAGE_KEY);
  write.catch(() => undefined);
}

/** Load a rest saved before the app was closed; a rest started since wins. */
export async function restoreRest(): Promise<void> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
  if (!raw || current) return;
  try {
    const saved = JSON.parse(raw) as Rest;
    if (typeof saved.startedAt === 'number' && typeof saved.seconds === 'number' && typeof saved.workoutId === 'string') {
      current = saved;
      emit();
    }
  } catch {
    // a broken copy is just no rest
  }
}

/** Forget the rest: on sign out, so the next account does not inherit it. */
export async function clearRestTimer(): Promise<void> {
  current = null;
  emit();
  await AsyncStorage.removeItem(STORAGE_KEY);
}

export function useRest(): Rest | null {
  return useSyncExternalStore(subscribe, getRest, getRest);
}

/**
 * Mounted once at the root: restores a saved rest, and buzzes once when the rest is up,
 * whichever screen is showing.
 */
export function useRestTimerRoot(): void {
  const rest = useRest();
  useEffect(() => {
    void restoreRest();
  }, []);
  useEffect(() => {
    if (!rest) return;
    const left = rest.startedAt + rest.seconds * 1000 - Date.now();
    if (left <= 0) return;
    const timer = setTimeout(() => haptics.success(), left);
    return () => clearTimeout(timer);
  }, [rest]);
}
