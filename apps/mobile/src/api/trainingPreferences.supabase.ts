import type { TrainingPreferences, TrainingPreferencesService } from '@/types/trainingPreferences';

import { supabase } from './supabase';

const COLUMNS = 'goal, experience, split, days_per_week, session_minutes, equipment, excluded_muscles';

export const supabaseTrainingPreferences: TrainingPreferencesService = {
    async get() {
        const { data, error } = await supabase.from('training_preferences').select(COLUMNS).maybeSingle();
        if (error) throw new Error('Couldn’t load your training preferences. Check your connection');
        return data as TrainingPreferences | null;
    },

    async save(prefs) {
        const { data, error } = await supabase
            .from('training_preferences')
            .upsert(prefs, { onConflict: 'user_id' })
            .select(COLUMNS)
            .single();
        if (error) throw new Error('Couldn’t save your training preferences. Check your connection');
        return data as TrainingPreferences;
    },
};
