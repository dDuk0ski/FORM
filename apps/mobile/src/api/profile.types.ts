import type { Units } from '@/types/bodyMetrics';
import type { Goal } from '@/types/setup';

// The part of public.profiles the Profile tab reads and writes. Goal comes from Mason's setup
// types, units from the body metrics types, so there is one definition of each.
// Sex, birth date and activity level are set during onboarding and not edited here.
// is_premium and timezone are never read or shown by Profile.

export const GOALS: readonly Goal[] = ['lose', 'maintain', 'gain'];
export const UNIT_SYSTEMS: readonly Units[] = ['metric', 'imperial'];

export interface Profile {
  /** Null when the person has not picked one yet (e.g. onboarding not finished). */
  goal: Goal | null;
  /** Missing or unknown is 'imperial' (the same rule as useUnits). */
  units: Units;
  /** Null when unknown. Never 0. */
  heightCm: number | null;
}

/** The only fields Profile can change. Anything left out is not sent. */
export type ProfileUpdate = {
  goal?: Goal;
  units?: Units;
};

/** Failure from the profile service, with a message that is safe to show to the user. */
export class ProfileError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ProfileError';
    this.code = code;
  }
}

export interface ProfileService {
  get(): Promise<Profile>;
  /** Saves only the given fields and resolves to the whole profile after the save. */
  update(patch: ProfileUpdate): Promise<Profile>;
}

/** Where the profile is stored: "mock" is this device only. */
export type ProfileDataSource = 'mock' | 'api';

export function isGoal(value: unknown): value is Goal {
  return (GOALS as readonly unknown[]).includes(value);
}

export function isUnits(value: unknown): value is Units {
  return (UNIT_SYSTEMS as readonly unknown[]).includes(value);
}

/** Refuses anything outside the profiles CHECK constraints before it is sent or stored. */
export function assertValidUpdate(patch: ProfileUpdate): void {
  if (patch.goal !== undefined && !isGoal(patch.goal)) {
    throw new ProfileError('invalid', 'That goal is not one of the options.');
  }
  if (patch.units !== undefined && !isUnits(patch.units)) {
    throw new ProfileError('invalid', 'Those units are not one of the options.');
  }
}
