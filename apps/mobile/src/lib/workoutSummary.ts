import type { WorkoutDetail } from '@/types/workout';

import { displayName, kgToLb } from './training';

export type WorkoutSummary = {
  exercises: number;
  /** Working sets only: a cardio "done" marker (0 reps) is not a set. */
  sets: number;
  /** Weight x reps over every set, in lb. */
  volumeLb: number;
  /** Change in volume from `previous`, in lb; null without a previous workout. */
  volumeChangeLb: number | null;
  /** Exercises whose heaviest set beat the previous workout's, heaviest gain first. */
  gains: { name: string; lb: number }[];
};

const heaviestKg = (exercise: WorkoutDetail['exercises'][number]) =>
  Math.max(0, ...exercise.sets.filter((set) => set.reps > 0).map((set) => set.weight_kg));

function volumeLb(workout: WorkoutDetail): number {
  return workout.exercises
    .flatMap((exercise) => exercise.sets)
    .reduce((sum, set) => sum + kgToLb(set.weight_kg) * set.reps, 0);
}

/** What the finished-workout card says: totals, and what went up since `previous`. */
export function summarizeWorkout(
  workout: WorkoutDetail,
  previous: WorkoutDetail | null = null,
): WorkoutSummary {
  const sets = workout.exercises.flatMap((exercise) => exercise.sets).filter((set) => set.reps > 0);
  const volume = volumeLb(workout);
  const gains: WorkoutSummary['gains'] = [];
  if (previous) {
    for (const exercise of workout.exercises) {
      const before = previous.exercises.find((other) => other.exercise_id === exercise.exercise_id);
      if (!before) continue;
      const lb = Math.round(kgToLb(heaviestKg(exercise)) - kgToLb(heaviestKg(before)));
      if (lb > 0) gains.push({ name: displayName(exercise.exercise_name), lb });
    }
  }
  return {
    exercises: workout.exercises.length,
    sets: sets.length,
    volumeLb: Math.round(volume),
    volumeChangeLb: previous ? Math.round(volume - volumeLb(previous)) : null,
    gains: gains.sort((a, b) => b.lb - a.lb),
  };
}
