import { env } from './env';
import { mockInsightsService } from './insights.mock';
import { createSupabaseInsightsService } from './insights.supabase';
import { supabase } from './supabase';

export const insightsService = env.useMocks
  ? mockInsightsService
  : createSupabaseInsightsService(supabase);
