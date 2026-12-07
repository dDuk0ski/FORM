import { mockInsightsService, sampleTraining } from '@/api/insights.mock';
import { mockWorkouts } from '@/api/workouts.mock';
import { addDays, todayLocal } from '@/lib/dates';
import { strengthHighlights } from '@/lib/strengthHistory';

const TODAY = '2026-12-06';

describe('sampleTraining', () => {
  it('trains three lifts on Mondays, Wednesdays and Fridays, before today only', () => {
    const sets = sampleTraining(TODAY);
    expect(new Set(sets.map((s) => s.exercise))).toEqual(
      new Set(['barbell full squat', 'barbell bench press', 'barbell romanian deadlift']),
    );
    expect(sets.every((s) => s.date < TODAY && s.date >= addDays(TODAY, -55))).toBe(true);
  });

  it('has a squat that went up this month with a fresh best', () => {
    const squat = strengthHighlights(sampleTraining(TODAY), TODAY).find(
      (h) => h.exercise === 'barbell full squat',
    );
    expect(squat!.changeKg).toBeGreaterThan(0);
    expect(squat!.freshRecord).toBe(true);
  });
});

describe('mockInsightsService.training', () => {
  it('keeps to the range and includes sets logged on this device', async () => {
    const today = todayLocal();
    const workout = await mockWorkouts.start('Test');
    const exercise = await mockWorkouts.addExercise(workout.id, 'ex-squat');
    await mockWorkouts.logSet(exercise.id, { set_index: 0, weight_kg: 20, reps: 10, rir: 2 });
    const sets = await mockInsightsService.training(addDays(today, -6), today);
    expect(sets.every((s) => s.date >= addDays(today, -6) && s.date <= today)).toBe(true);
    expect(sets.some((s) => s.date === today && s.weight_kg === 20 && s.reps === 10)).toBe(true);
  });
});
