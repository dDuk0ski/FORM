export type TrainingGoal = 'hypertrophy' | 'strength' | 'general_fitness';
export type Experience = 'beginner' | 'intermediate' | 'advanced';
export type Split = 'full_body' | 'upper_lower' | 'push_pull_legs' | 'ppl_upper_lower' | 'bro_split';

export interface TrainingPreferences {
    goal: TrainingGoal;
    experience: Experience;
    split: Split;
    days_per_week: number;
    session_minutes: number;
    equipment: string[];
    excluded_muscles: string[];
}

export type TrainingPreferencesService = {
    // null until fitness onboarding is done
    get(): Promise<TrainingPreferences | null>;
    save(prefs: TrainingPreferences): Promise<TrainingPreferences>;
};
