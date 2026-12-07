import { env } from './env';
import { mockNutrientService } from './nutrients.mock';
import { createSupabaseNutrientService } from './nutrients.supabase';
import { supabase } from './supabase';

export const nutrientService = env.useMocks
  ? mockNutrientService
  : createSupabaseNutrientService(supabase);
