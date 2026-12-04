import type { TrainingPreferencesService } from '@/types/trainingPreferences';

import { env } from './env';
import { mockTrainingPreferences } from './trainingPreferences.mock';
import { supabaseTrainingPreferences } from './trainingPreferences.supabase';

export const trainingPreferences: TrainingPreferencesService = env.useMocks
    ? mockTrainingPreferences
    : supabaseTrainingPreferences;
