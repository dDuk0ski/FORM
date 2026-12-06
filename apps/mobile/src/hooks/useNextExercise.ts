import type { Href } from 'expo-router';

import { useTodayWorkout } from '@/hooks/useWorkouts';

/**
 * Where "log a workout" should go: set logging for the next exercise up today, or Train
 * when nothing is planned or everything is done.
 */
export function useWorkoutShortcut(): Href {
  const { workout } = useTodayWorkout();
  const next = workout?.exercises.find((exercise) => exercise.sets.length === 0);
  return workout && next
    ? { pathname: '/log-sets', params: { workoutId: workout.id, workoutExerciseId: next.id } }
    : '/train';
}
