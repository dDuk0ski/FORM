import { ageOn, restingRate, startingCalories } from '@/lib/startingTargets';

const today = new Date(2026, 11, 6);

describe('starting calorie estimate', () => {
  it('counts age from the birth date', () => {
    expect(ageOn('2004-12-06', today)).toBe(22);
    expect(ageOn('2004-12-07', today)).toBe(21);
  });

  it('uses Mifflin-St Jeor for the resting rate', () => {
    // 80 kg, 180 cm, 30 y: 800 + 1125 - 150 = 1775, +5 male, -161 female
    expect(restingRate('male', 80, 180, 30)).toBe(1780);
    expect(restingRate('female', 80, 180, 30)).toBe(1614);
  });

  it('applies activity and goal, rounded to 10', () => {
    const profile = { sex: 'male' as const, birthDate: '1996-01-01' };
    const body = { heightFeet: 5, heightInches: 11, weight: 176, activity: 'moderate' as const, goal: 'maintain' as const };
    const maintain = startingCalories(profile, body, today)!;
    expect(maintain % 10).toBe(0);
    expect(maintain).toBeGreaterThan(2600);
    expect(maintain).toBeLessThan(2800);
    expect(startingCalories(profile, { ...body, goal: 'gain' }, today)).toBe(maintain + 300);
    expect(startingCalories(profile, { ...body, goal: 'lose' }, today)).toBe(maintain - 500);
  });

  it('waits for the earlier setup steps', () => {
    expect(startingCalories(undefined, undefined)).toBeNull();
  });
});
