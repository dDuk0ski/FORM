import {
  createSupabaseBodyMetricsService,
  type BodyMetricsClient,
} from '@/api/bodyMetrics.supabase';
import { BodyMetricsError } from '@/api/bodyMetrics.types';

// A fake Supabase client: records every query-builder call and answers from `respond`.
// No network, no live database.
type Call = { table: string; steps: [string, unknown[]][] };
type Result = { data: unknown; error: { code?: string; message: string } | null };

const SESSION = { user: { id: 'user-1' }, access_token: 'token' };

function fakeClient(respond: (call: Call) => Result, session: unknown = SESSION) {
  const calls: Call[] = [];
  const from = (table: string) => {
    const call: Call = { table, steps: [] };
    calls.push(call);
    const builder: Record<string, unknown> = {};
    for (const method of ['select', 'eq', 'order', 'limit', 'upsert', 'single', 'maybeSingle']) {
      builder[method] = (...args: unknown[]) => {
        call.steps.push([method, args]);
        return builder;
      };
    }
    builder.then = (resolve: (r: Result) => unknown, reject: (e: unknown) => unknown) =>
      Promise.resolve(respond(call)).then(resolve, reject);
    return builder;
  };
  const auth = {
    getSession: jest.fn(() => Promise.resolve({ data: { session }, error: null })),
  };
  return { client: { from, auth } as unknown as BodyMetricsClient, calls, auth };
}

const ok = (data: unknown): Result => ({ data, error: null });
const err = (code: string, message = 'raw server text: permission denied'): Result => ({
  data: null,
  error: { code, message },
});

describe('Supabase BodyMetricsService: list', () => {
  it('reads body_metrics newest first with the limit, and parses numeric strings', async () => {
    const fake = fakeClient(() =>
      ok([
        { date: '2026-11-20', weight_kg: '78.47', waist_cm: '81.3' },
        { date: '2026-11-19', weight_kg: 79, waist_cm: null },
      ]),
    );
    const list = await createSupabaseBodyMetricsService(fake.client).list(7);

    expect(fake.calls[0]!.table).toBe('body_metrics');
    expect(fake.calls[0]!.steps).toEqual([
      ['select', ['date, weight_kg, waist_cm']],
      ['order', ['date', { ascending: false }]],
      ['limit', [7]],
    ]);
    expect(list).toEqual([
      { date: '2026-11-20', weightKg: 78.47, waistCm: 81.3 },
      { date: '2026-11-19', weightKg: 79, waistCm: null },
    ]);
  });

  it('defaults to 30 rows', async () => {
    const fake = fakeClient(() => ok([]));
    await createSupabaseBodyMetricsService(fake.client).list();
    expect(fake.calls[0]!.steps).toContainEqual(['limit', [30]]);
  });

  it('turns a non-finite waist into null, never 0', async () => {
    const fake = fakeClient(() =>
      ok([{ date: '2026-11-20', weight_kg: '80', waist_cm: 'not a number' }]),
    );
    const [row] = await createSupabaseBodyMetricsService(fake.client).list();
    expect(row!.waistCm).toBeNull();
  });

  it('refuses a row with no usable weight instead of showing 0', async () => {
    const fake = fakeClient(() => ok([{ date: '2026-11-20', weight_kg: 'NaN', waist_cm: null }]));
    await expect(createSupabaseBodyMetricsService(fake.client).list()).rejects.toThrow(
      'A saved weigh-in could not be shown.',
    );
  });

  it('asks the person to sign in when there is no session, without querying', async () => {
    const fake = fakeClient(() => ok([]), null);
    await expect(createSupabaseBodyMetricsService(fake.client).list()).rejects.toThrow(
      'Sign in to see your weigh-ins.',
    );
    expect(fake.calls).toHaveLength(0);
  });

  it('never shows raw server text', async () => {
    const fake = fakeClient(() => err('XX000', 'relation "secret" does not exist'));
    const promise = createSupabaseBodyMetricsService(fake.client).list();
    await expect(promise).rejects.toThrow('Your weigh-ins could not be loaded.');
  });
});

describe('Supabase BodyMetricsService: save', () => {
  it('upserts on (user_id, date) without sending user_id, and returns the saved row', async () => {
    const fake = fakeClient(() => ok({ date: '2026-11-20', weight_kg: '78.47', waist_cm: null }));
    const saved = await createSupabaseBodyMetricsService(fake.client).save({
      date: '2026-11-20',
      weightKg: 78.47,
      waistCm: null,
    });

    const call = fake.calls[0]!;
    expect(call.table).toBe('body_metrics');
    const upsert = call.steps.find(([method]) => method === 'upsert')!;
    expect(upsert[1]).toEqual([
      { date: '2026-11-20', weight_kg: 78.47, waist_cm: null },
      { onConflict: 'user_id,date' },
    ]);
    expect(upsert[1][0]).not.toHaveProperty('user_id');
    expect(call.steps).toContainEqual(['select', ['date, weight_kg, waist_cm']]);
    expect(call.steps).toContainEqual(['single', []]);
    expect(saved).toEqual({ date: '2026-11-20', weightKg: 78.47, waistCm: null });
  });

  it('says "Sign in" when there is no session, without writing', async () => {
    const fake = fakeClient(() => ok(null), null);
    const promise = createSupabaseBodyMetricsService(fake.client).save({
      date: '2026-11-20',
      weightKg: 80,
      waistCm: null,
    });
    await expect(promise).rejects.toThrow('Sign in to save your weight.');
    expect(fake.calls).toHaveLength(0);
  });

  it('says "Sign in" when reading the session throws', async () => {
    const fake = fakeClient(() => ok(null));
    fake.auth.getSession.mockImplementationOnce(() => Promise.reject(new Error('storage')));
    await expect(
      createSupabaseBodyMetricsService(fake.client).save({
        date: '2026-11-20',
        weightKg: 80,
        waistCm: null,
      }),
    ).rejects.toThrow('Sign in to save your weight.');
  });

  it.each(['42501', '23502', 'PGRST301'])('maps %s to "Sign in"', async (code) => {
    const fake = fakeClient(() => err(code));
    const promise = createSupabaseBodyMetricsService(fake.client).save({
      date: '2026-11-20',
      weightKg: 80,
      waistCm: null,
    });
    await expect(promise).rejects.toMatchObject({
      code: 'signed_out',
      message: 'Sign in to save your weight.',
    });
  });

  it('maps anything else to a generic safe message', async () => {
    const fake = fakeClient(() => err('23514', 'new row violates check constraint "secret"'));
    const promise = createSupabaseBodyMetricsService(fake.client).save({
      date: '2026-11-20',
      weightKg: 80,
      waistCm: null,
    });
    await expect(promise).rejects.toThrow(BodyMetricsError);
    await expect(promise).rejects.toThrow('Your weigh-in could not be saved.');
  });
});

describe('Supabase BodyMetricsService: units', () => {
  it('reads profiles.units for the signed-in user', async () => {
    const fake = fakeClient(() => ok({ units: 'metric' }));
    await expect(createSupabaseBodyMetricsService(fake.client).getUnits()).resolves.toBe('metric');
    expect(fake.calls[0]!.table).toBe('profiles');
    expect(fake.calls[0]!.steps).toEqual([
      ['select', ['units']],
      ['eq', ['id', 'user-1']],
      ['maybeSingle', []],
    ]);
  });

  it('treats a null, missing or unknown value as imperial', async () => {
    for (const data of [{ units: null }, null, { units: 'stones' }]) {
      const fake = fakeClient(() => ok(data));
      await expect(createSupabaseBodyMetricsService(fake.client).getUnits()).resolves.toBe(
        'imperial',
      );
    }
  });

  it('is imperial with no session, without querying', async () => {
    const fake = fakeClient(() => ok(null), null);
    await expect(createSupabaseBodyMetricsService(fake.client).getUnits()).resolves.toBe(
      'imperial',
    );
    expect(fake.calls).toHaveLength(0);
  });

  it('fails (safely) rather than guessing when the profile cannot be read', async () => {
    const fake = fakeClient(() => err('XX000'));
    await expect(createSupabaseBodyMetricsService(fake.client).getUnits()).rejects.toThrow(
      'Your units could not be loaded.',
    );
  });
});
