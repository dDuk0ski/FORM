import type { SavedMealService } from '@/types/savedMeal';

import { env } from './env';
import { mockSavedMealService } from './savedMeals.mock';
import { createSupabaseSavedMealService } from './savedMeals.supabase';
import { supabase } from './supabase';

// The seam between the saved meal screens and where saved meals live: on this device in mock
// mode, Supabase with EXPO_PUBLIC_USE_MOCKS=0. Logging one goes through foodService.

export const savedMealService: SavedMealService = env.useMocks
  ? mockSavedMealService
  : createSupabaseSavedMealService(supabase);
