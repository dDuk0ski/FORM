import type { WorkoutDetail } from '@/types/workout';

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

// "Monday, Nov 9"
export function todayLabel(now: Date = new Date()): string {
    return now.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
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
    const progress = done === 0 ? '' : done === count ? ' All done, nice work!' : ` ${done} of ${count} done.`;
    return `${count} ${count === 1 ? 'exercise' : 'exercises'} today${list ? `, focusing on ${list}` : ''}.${progress}`;
}
