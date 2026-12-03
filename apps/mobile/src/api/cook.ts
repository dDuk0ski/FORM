import { mockCookService } from './cook.mock';
import type { CookService } from './cook.types';

// The single switch between the Cook screens and wherever their data lives, like api/foods.ts.
// Screens and hooks import `cookService` and never touch AsyncStorage or Supabase directly.
//
// Only the mock exists so far. Once sign-in and the real pantry (PR #29) are on main, add
// cook.supabase.ts (reads pantry_items; the hive stays on the phone, since it has no table) and
// pick it here with `env.useMocks ? mockCookService : supabaseCookService`.

export type { CookService } from './cook.types';

export const cookService: CookService = mockCookService;
