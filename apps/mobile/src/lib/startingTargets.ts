import type { ActivityLevel, BodyStatsInput, Goal, ProfileInput } from '@/types/setup';

// The starting calorie estimate shown at the end of setup. Same rules as the backend's formula
// prior (form_ml/energy.py and targets.py), so onboarding and Today agree on day one:
// Mifflin-St Jeor resting rate x activity factor, then the goal offset, never below rest.

export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

const DEFICIT_KCAL = 500;
const SURPLUS_KCAL = 300;
const MAX_WEEKLY_LOSS_FRACTION = 0.01;
const KCAL_PER_KG = 7700;
const LB_TO_KG = 0.45359237;
const IN_TO_CM = 2.54;

export function ageOn(birthDate: string, today: Date = new Date()): number {
  const [year, month, day] = birthDate.split('-').map(Number) as [number, number, number];
  let age = today.getFullYear() - year;
  if (today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)) {
    age -= 1;
  }
  return age;
}

export function restingRate(sex: 'male' | 'female', weightKg: number, heightCm: number, age: number) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return sex === 'male' ? base + 5 : base - 161;
}

function goalOffset(goal: Goal, weightKg: number): number {
  if (goal === 'lose') return -Math.min(DEFICIT_KCAL, (MAX_WEEKLY_LOSS_FRACTION * weightKg * KCAL_PER_KG) / 7);
  if (goal === 'gain') return SURPLUS_KCAL;
  return 0;
}

/** Daily calories to start from, rounded to 10, or null until setup has the inputs. */
export function startingCalories(
  profile: ProfileInput | undefined,
  body: BodyStatsInput | undefined,
  today: Date = new Date(),
): number | null {
  if (!profile || !body) return null;
  const weightKg = body.weight * LB_TO_KG;
  const heightCm = (body.heightFeet * 12 + body.heightInches) * IN_TO_CM;
  const rest = restingRate(profile.sex, weightKg, heightCm, ageOn(profile.birthDate, today));
  const kcal = Math.max(rest, rest * ACTIVITY_FACTORS[body.activity] + goalOffset(body.goal, weightKg));
  return Math.round(kcal / 10) * 10;
}
