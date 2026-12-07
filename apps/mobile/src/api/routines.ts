import type { RoutineService } from '@/types/routine';

import { env } from './env';
import { mockRoutines } from './routines.mock';
import { createSupabaseRoutineService } from './routines.supabase';
import { supabase } from './supabase';

export const routines: RoutineService = env.useMocks ? mockRoutines : createSupabaseRoutineService(supabase);
