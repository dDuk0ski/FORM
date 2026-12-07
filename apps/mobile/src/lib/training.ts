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
        .slice(0, count);
}

// The lifts most people mean by a good session, best first, by exact catalog name. Recommendations
// take the first ones the user's equipment allows; the browse list is only a fallback, because it
// comes back alphabetically ("archer push up", "astride jumps") and is mostly niche variations.
export const STAPLE_EXERCISES: Record<ExerciseGroup, string[]> = {
    legs: [
        'barbell full squat',
        'barbell romanian deadlift',
        'sled 45° leg press',
        'dumbbell goblet squat',
        'barbell deadlift',
        'dumbbell lunge',
        'barbell front squat',
        'dumbbell romanian deadlift',
        'lever seated leg curl',
        'lever leg extension',
        'kettlebell goblet squat',
        'walking lunge',
    ],
    push: [
        'barbell bench press',
        'dumbbell bench press',
        'barbell seated overhead press',
        'dumbbell standing overhead press',
        'barbell incline bench press',
        'dumbbell incline bench press',
        'dumbbell seated shoulder press',
        'chest dip',
        'push-up',
        'cable pushdown',
        'dumbbell lateral raise',
    ],
    pull: [
        'barbell bent over row',
        'pull-up',
        'cable pulldown',
        'cable seated row',
        'dumbbell bent over row',
        'chin-up',
        'lever seated row',
        'barbell pendlay row',
        'inverted row',
        'dumbbell biceps curl',
        'dumbbell hammer curl',
        'barbell curl',
    ],
    cardio: ['run', 'jump rope', 'burpee', 'mountain climber'],
};

// Catalog duplicates and oddities that make poor suggestions: "(male)", "(side pov)", "v. 2".
export function isPlainExercise(name: string): boolean {
    return !/[()]|\bv\.\s?\d|\bpov\b/i.test(name);
}

// Staples in their listed order first, then the rest (plain names, compound first).
export function rankForRecommendation(group: ExerciseGroup, staples: Exercise[], others: Exercise[]): Exercise[] {
    const order = STAPLE_EXERCISES[group];
    const ranked = staples
        .filter((e) => order.includes(e.name))
        .sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
    const seen = new Set(ranked.map((e) => e.id));
    const rest = others
        .filter((e) => !seen.has(e.id) && isPlainExercise(e.name))
        .sort((a, b) => Number(b.is_compound) - Number(a.is_compound));
    return [...ranked, ...rest];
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
    const done = workout.exercises.filter((e) => e.sets.length > 0).length;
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

// one word for a 0-100 readiness score
export function readinessLevel(score: number): 'Low' | 'OK' | 'Good' {
    if (score < 50) return 'Low';
    if (score < 75) return 'OK';
    return 'Good';
}

// which logger an exercise gets
export type InputMode = 'weighted' | 'bodyweight' | 'done';

export function inputMode(exercise: { category: string | null; equipment: string[] }): InputMode {
    if (exercise.category === 'cardio' || exercise.category === 'stretching') return 'done';
    if (exercise.equipment.length > 0 && exercise.equipment.every((e) => e === 'body_weight')) return 'bodyweight';
    return 'weighted';
}
