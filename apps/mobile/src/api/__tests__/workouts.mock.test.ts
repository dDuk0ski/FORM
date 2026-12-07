import { mockWorkouts } from '../workouts.mock';

it('returns past sets of the asked exercises across workouts, without removed ones', async () => {
  const first = await mockWorkouts.start('Legs');
  const squat = await mockWorkouts.addExercise(first.id, 'ex-squat');
  const rdl = await mockWorkouts.addExercise(first.id, 'ex-rdl');
  await mockWorkouts.logSet(squat.id, { set_index: 1, weight_kg: 100, reps: 5, rir: null });
  await mockWorkouts.logSet(rdl.id, { set_index: 1, weight_kg: 80, reps: 8, rir: 2 });
  const gone = await mockWorkouts.logSet(squat.id, { set_index: 2, weight_kg: 100, reps: 5, rir: null });
  await mockWorkouts.removeSet(gone.id);

  const second = await mockWorkouts.start('Legs again');
  const squat2 = await mockWorkouts.addExercise(second.id, 'ex-squat');
  await mockWorkouts.logSet(squat2.id, { set_index: 1, weight_kg: 105, reps: 5, rir: 1 });

  const history = await mockWorkouts.setHistory(['ex-squat']);
  expect(history.map((s) => [s.workout_id, s.weight_kg])).toEqual([
    [first.id, 100],
    [second.id, 105],
  ]);
  expect(history.every((s) => s.exercise_id === 'ex-squat')).toBe(true);
});
