import type { SFSymbol } from 'expo-symbols';

import type { Exercise, ExerciseGroup } from '@/types/exercise';
import type { TrainingPreferences } from '@/types/trainingPreferences';
import type { WorkoutDetail } from '@/types/workout';

export const EXERCISE_PAGE_SIZE = 40;

// which primary muscles count as push, pull or legs. cardio goes by category instead
export const GROUP_MUSCLES: Record<Exclude<ExerciseGroup, 'cardio'>, string[]> = {
    push: ['chest', 'front_delts', 'side_delts', 'triceps'],
    pull: ['lats', 'upper_back', 'biceps', 'rear_delts', 'forearms', 'upper_traps', 'lower_back'],
    legs: ['quadriceps', 'hamstrings', 'glutes', 'calves', 'abductors', 'adductors'],
};

// stretches and cardio don't count as push/pull/legs
export const LIFTING_CATEGORIES = ['strength', 'olympic_weightlifting'];

export function exerciseGroup(exercise: Pick<Exercise, 'category' | 'primary_muscles'>): ExerciseGroup | null {
    if (exercise.category === 'cardio') return 'cardio';
    if (!LIFTING_CATEGORIES.includes(exercise.category ?? '')) return null;
    const groups = Object.keys(GROUP_MUSCLES) as (keyof typeof GROUP_MUSCLES)[];
    return groups.find((g) => exercise.primary_muscles.some((m) => GROUP_MUSCLES[g].includes(m))) ?? null;
}

const GROUP_ICONS: Record<ExerciseGroup, SFSymbol> = {
    push: 'figure.strengthtraining.traditional',
    pull: 'figure.rower',
    legs: 'figure.step.training',
    cardio: 'figure.run',
};

export function groupIcon(group: ExerciseGroup | null): SFSymbol {
    return group ? GROUP_ICONS[group] : 'figure.core.training';
}

const GROUP_WORKOUT_NAMES: Record<ExerciseGroup, string> = {
    push: 'Push day',
    pull: 'Pull day',
    legs: 'Leg day',
    cardio: 'Cardio',
};

// temp until the generator: skip what's already in the workout, what hits an area to
// avoid, and what needs equipment they don't have. compounds go first
export function pickRecommended(
    candidates: Exercise[],
    prefs: Pick<TrainingPreferences, 'equipment' | 'excluded_muscles'> | null | undefined,
    existingIds: string[],
    count: number,
    // cardio equipment isn't something setup asks about
    { checkEquipment = true }: { checkEquipment?: boolean } = {},
): Exercise[] {
    return candidates
        .filter((e) => !existingIds.includes(e.id))
        .filter((e) => !prefs || !e.primary_muscles.some((m) => prefs.excluded_muscles.includes(m)))
        .filter((e) => !prefs || !checkEquipment || e.equipment.every((eq) => prefs.equipment.includes(eq)))
        .sort((a, b) => Number(b.is_compound) - Number(a.is_compound))
        .slice(0, count);
}

// card subtext
export function recommendLabel(exercise: Pick<Exercise, 'category' | 'primary_muscles'>): string {
    if (exercise.category === 'cardio' || exercise.primary_muscles.length === 0) return 'Cardio';
    return muscleLabel(exercise.primary_muscles, 1);
}

// name for a workout started by adding this exercise
export function workoutNameFor(exercise: Pick<Exercise, 'category' | 'primary_muscles'>): string {
    const group = exerciseGroup(exercise);
    return group ? GROUP_WORKOUT_NAMES[group] : 'Workout';
}

// catalog names are lowercase: "barbell full squat" -> "Barbell full squat"
export function displayName(name: string): string {
    return name.charAt(0).toUpperCase() + name.slice(1);
}

const SHORT_MUSCLES: Record<string, string> = {
    quadriceps: 'quads',
    front_delts: 'front delts',
    rear_delts: 'rear delts',
    side_delts: 'side delts',
    upper_back: 'upper back',
    lower_back: 'lower back',
};

function muscleName(muscle: string): string {
    return SHORT_MUSCLES[muscle] ?? muscle.replace(/_/g, ' ');
}

// "Quads · glutes"
export function muscleLabel(muscles: string[], max = 2): string {
    return displayName(muscles.slice(0, max).map(muscleName).join(' · '));
}

// TODO(Train): use the generator's rationale
export function workoutSummary(workout: WorkoutDetail | null | undefined): string {
    if (!workout || workout.exercises.length === 0) {
        return 'Nothing planned yet. Add exercises yourself or get a recommended workout.';
    }
    const count = workout.exercises.length;
    const muscles = [...new Set(workout.exercises.flatMap((e) => e.muscles.slice(0, 1)))].map(muscleName);
    const list = muscles.length > 1 ? `${muscles.slice(0, -1).join(', ')} and ${muscles.at(-1)}` : muscles[0];
    const done = workout.exercises.filter(isExerciseDone).length;
    const finished = workout.duration_minutes !== null ? ` Finished in ${workout.duration_minutes} min, nice work!` : ' All done, nice work!';
    const progress = done === 0 ? '' : done === count ? finished : ` ${done} of ${count} done.`;
    return `${count} ${count === 1 ? 'exercise' : 'exercises'} today${list ? `, focusing on ${list}` : ''}.${progress}`;
}

export function kgToLb(kg: number): number {
    return Math.round(kg * 2.20462 * 2) / 2;
}

export function lbToKg(lb: number): number {
    return Math.round(lb * 0.45359237 * 100) / 100;
}

export function formatLb(lb: number): string {
    return String(Math.round(lb * 10) / 10);
}

// first set to last set, at least a minute. no timer needed since every set has logged_at
export function workoutMinutes(workout: WorkoutDetail): number {
    const times = workout.exercises.flatMap((e) => e.sets.map((s) => new Date(s.logged_at).getTime()));
    if (times.length === 0) return 1;
    return Math.max(1, Math.round((Math.max(...times) - Math.min(...times)) / 60_000));
}

// every exercise has at least one set
export function isWorkoutDone(workout: WorkoutDetail): boolean {
    return workout.exercises.length > 0 && workout.exercises.every((e) => e.sets.length > 0);
}

// sets planned for an exercise when the plan doesn't say
export const DEFAULT_SETS = 3;

// an exercise counts as done once all its planned sets are logged, not after the first one
export function isExerciseDone(exercise: { sets: unknown[]; prescribed_sets: number | null }): boolean {
    return exercise.sets.length >= (exercise.prescribed_sets ?? DEFAULT_SETS);
}

// at least one set logged anywhere, so the workout can be finished (skipped exercises are fine)
export function hasAnySet(workout: WorkoutDetail): boolean {
    return workout.exercises.some((e) => e.sets.length > 0);
}

// which logger an exercise gets
export type InputMode = 'weighted' | 'bodyweight' | 'done';

export function inputMode(exercise: { category: string | null; equipment: string[] }): InputMode {
    if (exercise.category === 'cardio' || exercise.category === 'stretching') return 'done';
    if (exercise.equipment.length > 0 && exercise.equipment.every((e) => e === 'body_weight')) return 'bodyweight';
    return 'weighted';
}
