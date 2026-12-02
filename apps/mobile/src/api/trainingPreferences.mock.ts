import type { TrainingPreferences, TrainingPreferencesService } from '@/types/trainingPreferences';

let saved: TrainingPreferences | null = null;

export const mockTrainingPreferences: TrainingPreferencesService = {
    async get() {
        return saved;
    },

    async save(prefs) {
        saved = prefs;
        return prefs;
    },
};
