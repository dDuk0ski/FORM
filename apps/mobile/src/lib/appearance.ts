import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Appearance } from 'react-native';

/** Light, dark, or follow the phone. Saved on this device only. */
export type AppearanceChoice = 'system' | 'light' | 'dark';

export const APPEARANCE_STORAGE_KEY = 'form.appearance.v1';

function isChoice(value: unknown): value is AppearanceChoice {
  return value === 'system' || value === 'light' || value === 'dark';
}

/** Overrides the color scheme app-wide (screens, sheets, the status bar). */
export function applyAppearance(choice: AppearanceChoice) {
  Appearance.setColorScheme?.(choice === 'system' ? 'unspecified' : choice);
}

async function readChoice(): Promise<AppearanceChoice> {
  const stored = await AsyncStorage.getItem(APPEARANCE_STORAGE_KEY).catch(() => null);
  return isChoice(stored) ? stored : 'system';
}

/** Called once at launch so a saved choice applies before the first screen. */
export async function restoreAppearance() {
  applyAppearance(await readChoice());
}

/** The saved choice and a setter that applies and saves it. */
export function useAppearance(): [AppearanceChoice, (choice: AppearanceChoice) => void] {
  const [choice, setChoice] = useState<AppearanceChoice>('system');
  useEffect(() => {
    let live = true;
    void readChoice().then((stored) => {
      if (live) setChoice(stored);
    });
    return () => {
      live = false;
    };
  }, []);
  const set = (next: AppearanceChoice) => {
    setChoice(next);
    applyAppearance(next);
    void AsyncStorage.setItem(APPEARANCE_STORAGE_KEY, next).catch(() => undefined);
  };
  return [choice, set];
}
