import type { SupabaseClient } from '@supabase/supabase-js';

import { DEFAULT_UNITS } from '@/types/bodyMetrics';

import {
  ProfileError,
  assertValidUpdate,
  isGoal,
  isUnits,
  type Profile,
  type ProfileService,
  type ProfileUpdate,
} from './profile.types';

// ProfileService backed by Supabase, public.profiles on main:
//   goal    'lose' | 'maintain' | 'gain' | null      (CHECK)
//   units   'metric' | 'imperial' | null             (CHECK; null is shown as imperial)
//   height_cm DECIMAL > 0 | null                     (CHECK)
// RLS scopes the row to the signed-in user. The row is created by a trigger at sign-up, so
// this only reads and updates it, filtered on the session's user id (Supabase refuses an
// update with no filter; RLS checks the id anyway). Only goal and units are ever written.
// A goal change makes the backend recompute calorie and macro targets.
// Server error text is never shown. Not used unless EXPO_PUBLIC_USE_MOCKS=0 (see profile.ts).

/** The part of the Supabase client this service uses; tests pass a fake. */
export type ProfileClient = Pick<SupabaseClient, 'from'> & {
  auth: Pick<SupabaseClient['auth'], 'getSession'>;
};

const COLUMNS = 'goal, units, height_cm';

interface Row {
  goal: unknown;
  units: unknown;
  height_cm: number | string | null;
}

interface DbError {
  code?: string;
  message: string;
}

// 42501: permission / RLS. PGRST301: the JWT was rejected (expired session).
const SIGNED_OUT_CODES = new Set(['42501', 'PGRST301']);
const NOT_FOUND = 'Your profile could not be found. Try signing in again.';

function toProfile(row: Row): Profile {
  const height = row.height_cm === null || row.height_cm === '' ? null : Number(row.height_cm);
  return {
    goal: isGoal(row.goal) ? row.goal : null,
    units: isUnits(row.units) ? row.units : DEFAULT_UNITS,
    heightCm: height !== null && Number.isFinite(height) && height > 0 ? height : null,
  };
}

/** Map a PostgREST / Postgres error to a message that is safe to show. Never server text. */
function fail(error: DbError, fallback: string, signedOut: string): never {
  if (error.code && SIGNED_OUT_CODES.has(error.code)) {
    throw new ProfileError('signed_out', signedOut);
  }
  if (error.code === '23514') {
    throw new ProfileError('invalid', 'That value isn’t allowed. Pick one of the options.');
  }
  throw new ProfileError('request_failed', fallback);
}

export function createSupabaseProfileService(client: ProfileClient): ProfileService {
  /** The signed-in user's id, or null. A failure to read the session counts as signed out. */
  async function sessionUserId(): Promise<string | null> {
    try {
      const { data } = await client.auth.getSession();
      return data.session?.user.id ?? null;
    } catch {
      return null;
    }
  }

  async function get(): Promise<Profile> {
    const signedOut = 'Sign in to see your profile.';
    const userId = await sessionUserId();
    if (userId === null) {
      throw new ProfileError('signed_out', signedOut);
    }
    const { data, error } = await client
      .from('profiles')
      .select(COLUMNS)
      .eq('id', userId)
      .maybeSingle();
    if (error) {
      fail(error, 'Your profile could not be loaded.', signedOut);
    }
    if (!data) {
      throw new ProfileError('not_found', NOT_FOUND);
    }
    return toProfile(data as unknown as Row);
  }

  return {
    get,

    async update(patch: ProfileUpdate): Promise<Profile> {
      const signedOut = 'Sign in to save your profile.';
      assertValidUpdate(patch);
      const fields: Record<string, string> = {};
      if (patch.goal !== undefined) fields.goal = patch.goal;
      if (patch.units !== undefined) fields.units = patch.units;
      if (Object.keys(fields).length === 0) {
        return get();
      }
      const userId = await sessionUserId();
      if (userId === null) {
        throw new ProfileError('signed_out', signedOut);
      }
      const { data, error } = await client
        .from('profiles')
        .update(fields)
        .eq('id', userId)
        .select(COLUMNS);
      if (error) {
        fail(error, 'Your profile could not be saved.', signedOut);
      }
      // No row back: the update matched nothing (missing row, or blocked by RLS).
      const rows = (data ?? []) as unknown as Row[];
      if (rows.length === 0) {
        throw new ProfileError('not_found', NOT_FOUND);
      }
      return toProfile(rows[0]!);
    },
  };
}
