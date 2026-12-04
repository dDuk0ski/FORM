import { supabase } from '@/api/supabase';

import { createWorkoutService } from './workouts.supabase';

export const workoutService = createWorkoutService(supabase);
