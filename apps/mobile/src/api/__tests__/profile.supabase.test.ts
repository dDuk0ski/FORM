import { createSupabaseProfileService, type ProfileClient } from '@/api/profile.supabase';
import { ProfileError, type ProfileUpdate } from '@/api/profile.types';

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
    for (const method of ['select', 'eq', 'update', 'maybeSingle']) {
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
  return { client: { from, auth } as unknown as ProfileClient, calls, auth };
}

const ok = (data: unknown): Result => ({ data, error: null });
const err = (code: string, message = 'raw server text: violates check constraint'): Result => ({
  data: null,
  error: { code, message },
});

describe('Supabase ProfileService: get', () => {
  it('reads goal, units and height for the signed-in user', async () => {
    const fake = fakeClient(() => ok({ goal: 'lose', units: 'metric', height_cm: '180.3' }));
    await expect(createSupabaseProfileService(fake.client).get()).resolves.toEqual({
      goal: 'lose',
      units: 'metric',
      heightCm: 180.3,
    });
    expect(fake.calls[0]!.table).toBe('profiles');
    expect(fake.calls[0]!.steps).toEqual([
      ['select', ['goal, units, height_cm']],
      ['eq', ['id', 'user-1']],
      ['maybeSingle', []],
    ]);
  });

  it('keeps unknown as null (goal, height) and null units as imperial, never 0', async () => {
    const fake = fakeClient(() => ok({ goal: null, units: null, height_cm: null }));
    await expect(createSupabaseProfileService(fake.client).get()).resolves.toEqual({
      goal: null,
      units: 'imperial',
      heightCm: null,
    });
  });

  it('says sign in when there is no session, without querying', async () => {
    const fake = fakeClient(() => ok(null), null);
    await expect(createSupabaseProfileService(fake.client).get()).rejects.toThrow(
      'Sign in to see your profile.',
    );
    expect(fake.calls).toHaveLength(0);
  });

  it('reports a missing row and server errors without server text', async () => {
    await expect(
      createSupabaseProfileService(fakeClient(() => ok(null)).client).get(),
    ).rejects.toThrow('Your profile could not be found. Try signing in again.');
    const failing = createSupabaseProfileService(fakeClient(() => err('XX000')).client);
    await expect(failing.get()).rejects.toThrow('Your profile could not be loaded.');
    await expect(failing.get()).rejects.not.toThrow(/raw server text/);
  });
});

describe('Supabase ProfileService: update', () => {
  it('updates only the given fields, filtered on the user id', async () => {
    const fake = fakeClient(() => ok([{ goal: 'gain', units: 'imperial', height_cm: 170 }]));
    await expect(
      createSupabaseProfileService(fake.client).update({ goal: 'gain' }),
    ).resolves.toEqual({ goal: 'gain', units: 'imperial', heightCm: 170 });
    expect(fake.calls[0]!.steps).toEqual([
      ['update', [{ goal: 'gain' }]],
      ['eq', ['id', 'user-1']],
      ['select', ['goal, units, height_cm']],
    ]);
  });

  it('sends units alone when only units change', async () => {
    const fake = fakeClient(() => ok([{ goal: 'maintain', units: 'metric', height_cm: null }]));
    await createSupabaseProfileService(fake.client).update({ units: 'metric' });
    expect(fake.calls[0]!.steps[0]).toEqual(['update', [{ units: 'metric' }]]);
  });

  it('refuses invalid values before sending anything', async () => {
    const fake = fakeClient(() => ok([]));
    await expect(
      createSupabaseProfileService(fake.client).update({
        goal: 'bulk',
      } as unknown as ProfileUpdate),
    ).rejects.toThrow(ProfileError);
    expect(fake.calls).toHaveLength(0);
  });

  it('maps errors to safe messages', async () => {
    const check = createSupabaseProfileService(fakeClient(() => err('23514')).client);
    await expect(check.update({ goal: 'lose' })).rejects.toThrow(
      'That value isn’t allowed. Pick one of the options.',
    );
    const rls = createSupabaseProfileService(fakeClient(() => err('42501')).client);
    await expect(rls.update({ goal: 'lose' })).rejects.toThrow('Sign in to save your profile.');
    const other = createSupabaseProfileService(fakeClient(() => err('XX000')).client);
    await expect(other.update({ goal: 'lose' })).rejects.toThrow(
      'Your profile could not be saved.',
    );
    const none = createSupabaseProfileService(fakeClient(() => ok([])).client);
    await expect(none.update({ goal: 'lose' })).rejects.toThrow(
      'Your profile could not be found. Try signing in again.',
    );
  });

  it('says sign in when there is no session', async () => {
    const fake = fakeClient(() => ok([]), null);
    await expect(
      createSupabaseProfileService(fake.client).update({ units: 'metric' }),
    ).rejects.toThrow('Sign in to save your profile.');
    expect(fake.calls).toHaveLength(0);
  });
});
