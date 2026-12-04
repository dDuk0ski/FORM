import type { WorkoutService } from '@/types/workout';

import { env } from './env';
import { mockWorkouts } from './workouts.mock';
import { supabaseWorkouts } from './workouts.supabase';

export const workouts: WorkoutService = env.useMocks ? mockWorkouts : supabaseWorkouts;
