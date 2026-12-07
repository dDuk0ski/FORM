import type { WorkoutDetail } from '@/types/workout';

const DEFAULT_SETS = 3;

type Exercise = WorkoutDetail['exercises'][number];

/** A workout is running once it has a set and until it is finished. */
export function isWorkoutRunning(workout: WorkoutDetail | null | undefined): workout is WorkoutDetail {
  return Boolean(workout && workout.duration_minutes === null && workout.exercises.some((e) => e.sets.length > 0));
}

/** When the first set was logged, in ms; null with no sets. */
export function workoutStartedAt(workout: WorkoutDetail): number | null {
  const times = workout.exercises.flatMap((e) => e.sets.map((s) => Date.parse(s.logged_at)));
  return times.length > 0 ? Math.min(...times) : null;
}

/** "4:05", "1:02:05". Never negative. */
export function elapsedClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

const lastLogged = (exercise: Exercise) => Math.max(-Infinity, ...exercise.sets.map((s) => Date.parse(s.logged_at)));

/**
 * The exercise to go back to: the one last logged into while it still has sets to go, else the
 * next one with nothing logged, else the last one touched.
 */
export function currentExercise(workout: WorkoutDetail): Exercise | null {
  const touched = workout.exercises.filter((e) => e.sets.length > 0).sort((a, b) => lastLogged(b) - lastLogged(a));
  const latest = touched[0];
  if (latest && latest.sets.length < (latest.prescribed_sets ?? DEFAULT_SETS)) return latest;
  return workout.exercises.find((e) => e.sets.length === 0) ?? latest ?? workout.exercises[0] ?? null;
}
