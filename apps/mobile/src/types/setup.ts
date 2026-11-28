export type Sex = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type Goal = 'lose' | 'maintain' | 'gain';
export type MacroPreset = 'balanced' | 'high-protein' | 'low-carb';

export type ProfileInput = {
    sex: Sex;
    birthDate: string;
};

export type BodyStatsInput = {
    heightFeet: number;
    heightInches: number;
    weight: number;
    activity: ActivityLevel;
    goal: Goal;
};

export type TargetsInput = {
    calories: number;
    preset: MacroPreset | null;
    proteinG: number;
    carbsG: number;
    fatG: number;
};

export type SetupData = {
    profile?: ProfileInput;
    bodyStats?: BodyStatsInput;
    targets?: TargetsInput;
    timezone?: string;
};

// what both setup services (mock and Supabase) provide, so hooks don't care which one runs
export type SetupService = {
    get(): Promise<SetupData>;
    /** Saves one step's slice and returns everything saved so far. */
    saveStep(step: SetupData): Promise<SetupData>;
};