# Profile tab

`src/app/(tabs)/profile.tsx`. Minimal on purpose: weight, goal, units and sign out, plus the way
into Progress. There is no Profile frame in the Figma exports, so it follows the food and
Progress screens: a tinted top (`headerProfile`), a white rounded sheet, soft-shadow cards and
the theme tokens.

## What it does now

Top to bottom:

| Card     | Shows                                                                                                                                                                    | Data                                              |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| Notice   | "Sample data", saved on this device only. Mock mode only.                                                                                                                | `PROFILE_DATA_SOURCE`, `BODY_METRICS_DATA_SOURCE` |
| Weight   | Latest weigh-in in the person's units with its date, or "No weigh-ins yet". Log weigh-in opens `/weigh-in`.                                                              | `useBodyMetrics()`, `useUnits()`                  |
| Progress | This month's weight change (last 30 days, e.g. "-3.4 lb this month"), or a hint when there are fewer than two weigh-ins in that window. View progress opens `/progress`. | `useBodyMetrics()`, `useUnits()`                  |
| Goal     | Lose / Maintain / Gain pills. Saves on tap, then "Saved". Note: "Your daily targets update after this."                                                                  | `useProfile()`, `useUpdateProfile()`              |
| Units    | Metric / Imperial pills. Saves on tap, then "Saved".                                                                                                                     | `useProfile()`, `useUpdateProfile()`              |
| Sign out | Mason's button and "Sign out?" confirm alert, unchanged.                                                                                                                 | `useSignOut()`                                    |

Every card has loading, empty (where it applies) and error states. Errors show only our own
messages (`ProfileError`, `BodyMetricsError`); anything else gets a fallback, never server text.

## Data

- `src/api/profile.ts` is the swap point: `profile.mock.ts` (default) or `profile.supabase.ts`
  when `EXPO_PUBLIC_USE_MOCKS=0`. Types in `src/api/profile.types.ts`; `Goal` comes from Mason's
  `src/types/setup.ts`, `Units` from `src/types/bodyMetrics.ts`.
- `useProfile()` returns `{ goal, units, heightCm }` under `['profile']`. Unknown goal and height
  are `null`; null units are `imperial`.
- `useUpdateProfile()` writes only `goal` and `units` (values outside the CHECK constraints are
  refused before sending). On success it sets `['profile']` and `['profile-units']` at once, then
  invalidates `['profile']`, `['profile-units']`, `['body-metrics']`, and `['ml']` when the goal
  changed (the backend recomputes calorie and macro targets, so Today and the food screens
  refetch).
- One source for units: in real mode `useUnits()` and Profile both read `profiles.units`. In mock
  mode Profile writes units under the key the mock weigh-in service reads
  (`form.mock.units.v1`), so Weigh in and Progress switch immediately.
- Real mode reads and updates `public.profiles` filtered on the session's user id (RLS scopes it
  anyway) and needs a signed-in Supabase session.
- Mock mode: this device only (AsyncStorage). Goal key `form.mock.profile_goal.v1`. With nothing
  saved, the goal falls back to what Mason's mock setup collected this session, then `maintain`;
  units default to `imperial`; height comes from that setup session or is `null`.

## Not built (TODO)

- Weekly insights: weight trend, strength trend, protein and calorie adherence, micronutrients
  averaging low.
- Premium: `profiles.is_premium` as a feature flag and a mock paywall. Profile never shows or
  edits `is_premium` or `timezone`.
- Editing sex, birth date, height and activity level. They are set during onboarding.
- Mason's readiness check-in: not built here and no button added. `BodyActions` keeps room for it.

## Known interaction

Mason's `setup.supabase.ts` sends `units: 'imperial'` on every setup step, so redoing setup in
real mode resets a Metric choice made on Profile. Left as is (his file).
