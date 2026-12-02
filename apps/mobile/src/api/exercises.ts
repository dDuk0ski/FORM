import type { ExerciseService } from '@/types/exercise';

import { env } from './env';
import { mockExercises } from './exercises.mock';
import { supabaseExercises } from './exercises.supabase';

export const exercises: ExerciseService = env.useMocks ? mockExercises : supabaseExercises;
