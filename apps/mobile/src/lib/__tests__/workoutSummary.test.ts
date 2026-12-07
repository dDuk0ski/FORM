import { summarizeWorkout } from '@/lib/workoutSummary';
import type { WorkoutDetail } from '@/types/workout';

const set = (weight_kg: number, reps: number, i = 1) => ({
  id: `s${weight_kg}-${reps}-${i}`,
  workout_exercise_id: 'we',
  set_index: i,
  weight_kg,
  reps,
  rir: null,
  logged_at: '2026-12-06T12:00:00Z',
});

const exercise = (exercise_id: string, name: string, sets: ReturnType<typeof set>[]) => ({
  id: `we-${exercise_id}`,
  workout_id: 'w',
  exercise_id,
  exercise_name: name,
  muscles: [],
  category: 'strength',
  equipment: ['barbell'],
  position: 1,
  prescribed_sets: null,
  prescribed_reps_min: null,
  prescribed_reps_max: null,
  prescribed_rir: null,
  prescribed_weight_kg: null,
  rest_seconds: null,
  sets,
});

const workout = (exercises: ReturnType<typeof exercise>[]): WorkoutDetail =>
  ({ id: 'w', name: 'Leg day', date: '2026-12-06', duration_minutes: 50, exercises }) as WorkoutDetail;

it('counts working sets and volume, leaving out cardio done markers', () => {
  const summary = summarizeWorkout(
    workout([
      exercise('squat', 'barbell full squat', [set(100, 5), set(100, 5, 2)]),
      exercise('bike', 'stationary bike', [set(0, 0)]),
    ]),
  );
  expect(summary).toMatchObject({ exercises: 2, sets: 2, volumeChangeLb: null, gains: [] });
  expect(summary.volumeLb).toBe(Math.round(100 * 2.20462 * 10));
});

it('names the lifts that went up since last time', () => {
  const before = workout([exercise('squat', 'barbell full squat', [set(95, 5)])]);
  const now = workout([exercise('squat', 'barbell full squat', [set(100, 5)])]);
  const summary = summarizeWorkout(now, before);
  expect(summary.gains).toEqual([{ name: 'Barbell full squat', lb: 11 }]);
  expect(summary.volumeChangeLb).toBeGreaterThan(0);
});
