import { currentExercise, elapsedClock, isWorkoutRunning, workoutStartedAt } from '@/lib/activeWorkout';
import type { WorkoutDetail } from '@/types/workout';

const set = (id: string, at: string) => ({
  id,
  workout_exercise_id: 'we',
  set_index: 1,
  weight_kg: 100,
  reps: 5,
  rir: null,
  logged_at: `2026-12-06T${at}:00Z`,
});

const exercise = (id: string, sets: ReturnType<typeof set>[], prescribed_sets: number | null = null) =>
  ({ id, exercise_id: `ex-${id}`, exercise_name: id, prescribed_sets, sets }) as unknown as WorkoutDetail['exercises'][number];

const workout = (exercises: WorkoutDetail['exercises'], duration_minutes: number | null = null): WorkoutDetail => ({
  id: 'w',
  name: 'Legs',
  date: '2026-12-06',
  duration_minutes,
  exercises,
});

describe('isWorkoutRunning', () => {
  it('needs a set and no finish', () => {
    expect(isWorkoutRunning(workout([exercise('a', [set('1', '10:00')])]))).toBe(true);
    expect(isWorkoutRunning(workout([exercise('a', [])]))).toBe(false);
    expect(isWorkoutRunning(workout([exercise('a', [set('1', '10:00')])], 45))).toBe(false);
    expect(isWorkoutRunning(null)).toBe(false);
  });
});

describe('workoutStartedAt', () => {
  it('is the first set', () => {
    const w = workout([exercise('a', [set('2', '10:20')]), exercise('b', [set('1', '10:05')])]);
    expect(workoutStartedAt(w)).toBe(Date.parse('2026-12-06T10:05:00Z'));
    expect(workoutStartedAt(workout([]))).toBeNull();
  });
});

describe('elapsedClock', () => {
  it('shows minutes and seconds, hours once past one', () => {
    expect(elapsedClock(0)).toBe('0:00');
    expect(elapsedClock(245_000)).toBe('4:05');
    expect(elapsedClock(3_725_000)).toBe('1:02:05');
    expect(elapsedClock(-5_000)).toBe('0:00');
  });
});

describe('currentExercise', () => {
  it('stays on the exercise in progress', () => {
    const w = workout([exercise('a', [set('1', '10:00')]), exercise('b', [])]);
    expect(currentExercise(w)?.id).toBe('a');
  });

  it('moves to the next untouched one once the last is done', () => {
    const w = workout([
      exercise('a', [set('1', '10:00'), set('2', '10:03')], 2),
      exercise('b', []),
      exercise('c', []),
    ]);
    expect(currentExercise(w)?.id).toBe('b');
  });

  it('follows the most recent set, not the list order', () => {
    const w = workout([exercise('a', [set('1', '10:00')]), exercise('b', [set('2', '10:10')])]);
    expect(currentExercise(w)?.id).toBe('b');
  });

  it('falls back to the last one touched when everything has sets', () => {
    const w = workout([
      exercise('a', [set('1', '10:00')], 1),
      exercise('b', [set('2', '10:10')], 1),
    ]);
    expect(currentExercise(w)?.id).toBe('b');
  });
});
