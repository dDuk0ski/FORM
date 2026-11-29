import type { SupabaseClient } from '@supabase/supabase-js';

import { DEFAULT_UNITS, type BodyMetric, type Units } from '@/types/bodyMetrics';

import { BodyMetricsError, SIGN_IN_TO_SAVE, type BodyMetricsService } from './bodyMetrics.types';

// BodyMetricsService backed by Supabase, using the names on main:
//   table  public.body_metrics(user_id, date DATE, weight_kg DECIMAL NOT NULL, waist_cm DECIMAL)
//          primary key (user_id, date), CHECK (weight_kg > 0)
//          (20261021170748_add_body_metrics_and_readiness_checkins.sql)
//   RLS    select / insert / update / delete own rows for `authenticated`
//          (20261021171109_add_body_metrics_readiness_rls.sql)
//   units  public.profiles.units, 'metric' | 'imperial' | null
//
// user_id: body_metrics.user_id defaults to auth.uid() on main
// (20261115200000_default_user_id_to_auth_uid.sql), so the app never sends it. One row per
// day: a second save on the same date is an upsert on (user_id, date) and UPDATEs that row.
// Writes need a signed-in Supabase session; without one the app says "Sign in".
//
// DECIMAL can arrive as a number or a numeric string. Anything non-finite is null; a row
// with no usable weight cannot be shown and is an error.
// Not used unless EXPO_PUBLIC_USE_MOCKS=0 (see bodyMetrics.ts).

/** The part of the Supabase client this service uses; tests pass a fake. */
export type BodyMetricsClient = Pick<SupabaseClient, 'from'> & {
  auth: Pick<SupabaseClient['auth'], 'getSession'>;
};

const COLUMNS = 'date, weight_kg, waist_cm';

type Numeric = number | string | null;

interface Row {
  date: string;
  weight_kg: Numeric;
  waist_cm: Numeric;
}

interface DbError {
  code?: string;
  message: string;
}

/** Postgres DECIMAL can arrive as a string. Null and non-finite are null, never 0. */
export function toNumber(value: Numeric | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

const UNEXPECTED_ROW = 'A saved weigh-in could not be shown.';

function toMetric(row: Row): BodyMetric {
  const weightKg = toNumber(row.weight_kg);
  if (weightKg === null || weightKg <= 0 || typeof row.date !== 'string') {
    throw new BodyMetricsError('unexpected_row', UNEXPECTED_ROW);
  }
  return { date: row.date, weightKg, waistCm: toNumber(row.waist_cm) };
}

// 42501: permission / RLS. 23502: NOT NULL user_id, i.e. auth.uid() was null (no session).
// PGRST301: the JWT was rejected (expired session).
const SIGNED_OUT_CODES = new Set(['42501', '23502', 'PGRST301']);

/** Map a PostgREST / Postgres error to a message that is safe to show. Never server text. */
function fail(error: DbError, fallback: string): never {
  if (error.code && SIGNED_OUT_CODES.has(error.code)) {
    throw new BodyMetricsError('signed_out', SIGN_IN_TO_SAVE);
  }
  throw new BodyMetricsError('request_failed', fallback);
}

export function createSupabaseBodyMetricsService(client: BodyMetricsClient): BodyMetricsService {
  /** The signed-in user's id, or null. A failure to read the session counts as signed out. */
  async function sessionUserId(): Promise<string | null> {
    try {
      const { data } = await client.auth.getSession();
      return data.session?.user.id ?? null;
    } catch {
      return null;
    }
  }

  return {
    async list(limit = 30): Promise<BodyMetric[]> {
      if ((await sessionUserId()) === null) {
        throw new BodyMetricsError('signed_out', 'Sign in to see your weigh-ins.');
      }
      const { data, error } = await client
        .from('body_metrics')
        .select(COLUMNS)
        .order('date', { ascending: false })
        .limit(limit);
      if (error) {
        fail(error, 'Your weigh-ins could not be loaded.');
      }
      return ((data ?? []) as unknown as Row[]).map(toMetric);
    },

    async save(metric: BodyMetric): Promise<BodyMetric> {
      if ((await sessionUserId()) === null) {
        throw new BodyMetricsError('signed_out', SIGN_IN_TO_SAVE);
      }
      // No user_id: the server fills it from the session (DEFAULT auth.uid(), see above).
      const { data, error } = await client
        .from('body_metrics')
        .upsert(
          { date: metric.date, weight_kg: metric.weightKg, waist_cm: metric.waistCm },
          { onConflict: 'user_id,date' },
        )
        .select(COLUMNS)
        .single();
      if (error) {
        fail(error, 'Your weigh-in could not be saved.');
      }
      if (!data) {
        throw new BodyMetricsError('request_failed', 'Your weigh-in could not be saved.');
      }
      return toMetric(data as unknown as Row);
    },

    async getUnits(): Promise<Units> {
      const userId = await sessionUserId();
      if (userId === null) {
        return DEFAULT_UNITS;
      }
      const { data, error } = await client
        .from('profiles')
        .select('units')
        .eq('id', userId)
        .maybeSingle();
      if (error) {
        // Not a silent fallback: guessing the wrong units would store the wrong weight.
        fail(error, 'Your units could not be loaded.');
      }
      const units = (data as { units?: unknown } | null)?.units;
      return units === 'metric' || units === 'imperial' ? units : DEFAULT_UNITS;
    },
  };
}
