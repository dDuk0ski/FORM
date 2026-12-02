import type { Exercise } from '@/types/exercise';

const base = { category: 'strength', secondary_muscles: [], instructions: null };

export const exercisesFixture: Exercise[] = [
    { ...base, id: 'ex-bench', name: 'barbell bench press', equipment: ['barbell'], primary_muscles: ['chest'], movement_pattern: 'horizontal_push', is_compound: true },
    { ...base, id: 'ex-squat', name: 'barbell full squat', equipment: ['barbell'], primary_muscles: ['quadriceps'], secondary_muscles: ['glutes'], movement_pattern: 'squat', is_compound: true },
    { ...base, id: 'ex-rdl', name: 'barbell romanian deadlift', equipment: ['barbell'], primary_muscles: ['hamstrings'], secondary_muscles: ['glutes'], movement_pattern: 'hip_dominant', is_compound: true },
    { ...base, id: 'ex-legpress', name: 'sled 45° leg press', equipment: ['sled_machine'], primary_muscles: ['quadriceps'], secondary_muscles: ['glutes'], movement_pattern: 'squat', is_compound: true },
    { ...base, id: 'ex-calf', name: 'standing calf raise', equipment: ['body_weight'], primary_muscles: ['calves'], movement_pattern: null, is_compound: false },
    { ...base, id: 'ex-deadlift', name: 'barbell deadlift', equipment: ['barbell'], primary_muscles: ['glutes'], movement_pattern: 'hip_dominant', is_compound: true },
    { ...base, id: 'ex-ohp', name: 'barbell standing overhead press', equipment: ['barbell'], primary_muscles: ['front_delts'], movement_pattern: 'vertical_push', is_compound: true },
    { ...base, id: 'ex-row', name: 'dumbbell bent over row', equipment: ['dumbbell'], primary_muscles: ['upper_back'], movement_pattern: 'horizontal_pull', is_compound: true },
    { ...base, id: 'ex-pullup', name: 'pull-up', equipment: ['body_weight'], primary_muscles: ['lats'], movement_pattern: 'vertical_pull', is_compound: true },
    { ...base, id: 'ex-curl', name: 'dumbbell biceps curl', equipment: ['dumbbell'], primary_muscles: ['biceps'], movement_pattern: 'elbow_flexion', is_compound: false },
    { ...base, id: 'ex-pushdown', name: 'cable triceps pushdown', equipment: ['cable'], primary_muscles: ['triceps'], movement_pattern: 'elbow_extension', is_compound: false },
    { ...base, id: 'ex-lunge', name: 'dumbbell lunge', equipment: ['dumbbell'], primary_muscles: ['quadriceps'], movement_pattern: 'squat', is_compound: true },
    { ...base, id: 'ex-run', name: 'run', category: 'cardio', equipment: ['body_weight'], primary_muscles: [], movement_pattern: null, is_compound: false },
    { ...base, id: 'ex-jumprope', name: 'jump rope', category: 'cardio', equipment: ['rope'], primary_muscles: ['calves'], movement_pattern: null, is_compound: false },
    { ...base, id: 'ex-plank', name: 'front plank', equipment: ['body_weight'], primary_muscles: ['abs'], movement_pattern: 'core', is_compound: false },
];
