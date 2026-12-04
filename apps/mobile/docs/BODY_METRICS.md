# Body metrics (weigh-ins)

The weigh-in screen (`src/app/(modals)/weigh-in.tsx`, opened from Profile's "Body" card)
logs today's weight and an optional waist, and shows the last 7 weigh-ins.

## Screen (after the "Weigh in" frame)

The screen follows Christian's `Weigh in WIPWIPWIWP` frame (marked WIP, may change). It uses
the shared `FoodSheetScreen`: a tinted header with the round back button ("Close") and the
date, then a white rounded sheet. From top to bottom:

- A decorative drag handle (`SheetHandle`, hidden from screen readers; the iOS modal already
  closes with a swipe down).
- The "Sample data" notice in mock mode.
- **Weight box** (`WeightBox`): a large decimal-pad input with "lb" or "kg" next to it, from
  `useUnits()`. Its start value (`startWeight` in `src/lib/weighIn.ts`):
  1. today's saved weight, else
  2. the most recent weigh-in (saving it as is logs that value for today), else
  3. **150 lb / 70 kg as a placeholder only**: grey hint text in an empty box, with a line
     saying it is only a starting point. "Log weight" on an empty box still says "Enter your
     weight.", so the placeholder is never saved until the person types or taps a step.
- **Step buttons** "-1", "-0.1", "+0.1", "+1" in the person's unit (`WeightSteps`). Steps are
  done in whole tenths (`stepWeight`), so 173.0 + 0.1 three times is exactly 173.3, and never
  go below 0. They step from what is in the box; while the box is empty or not a number they
  step from the start value. Typing and tapping edit the same text, so they stay in sync.
  Validation messages are unchanged.
- **Previous weigh-in** (`PreviousWeighInRow`): the newest weigh-in before today, in the
  food-row style (`TabbedRow`, scale symbol on a `weighInTab` tab). Title "Yesterday" or the
  date ("Mon, Nov 9"); subtitle the weekday and date for yesterday ("Monday, Nov 9") or "N
  days ago". Weigh-ins store a date only, so **no time is shown** (the frame's "5:25 pm" has
  no data behind it). On the right, its weight and a change pill: box value minus the
  previous weight, e.g. "-1.2". The pill uses the neutral `weightChange` token for both
  signs (the frame's green for a drop is not used: whether a drop is good depends on the
  goal). No pill while the box is empty or not a number; no row at all when there is no
  earlier weigh-in.
- **"+ Add waist"**: the optional waist box is hidden until tapped. It opens by itself when
  today already has a waist (so a saved waist is never hidden and then cleared). An unopened
  waist is saved as null.
- **"Log weight"**: full-width soft pill button. "Saved" / "Updated today's weigh-in" and
  the save error are unchanged.
- **Recent weigh-ins**: the last 7, unchanged, below the button.

Not built from the frame:

- The rotary dial (ticks, needle and the number in the middle). The weight box and step
  buttons are the only controls.
- The Today header and "Today's brief" behind the sheet (the Today tab is not part of this
  screen). The screen stays an iOS modal opened from Profile.
- The frame's placeholder text, and the time of day under the previous weigh-in.

Theme tokens added for this screen (light and dark): `weighInTab`, `weightChange`,
`sheetHandle`.

## Swap point

`src/api/bodyMetrics.ts` is the only place that decides where weigh-ins live, like
`src/api/foods.ts`:

| Mode           | When                                        | Implementation            |
| -------------- | ------------------------------------------- | ------------------------- |
| Mock (default) | `EXPO_PUBLIC_USE_MOCKS` is anything but `0` | `bodyMetrics.mock.ts`     |
| Real           | `EXPO_PUBLIC_USE_MOCKS=0`                   | `bodyMetrics.supabase.ts` |

Screens and hooks only call `bodyMetricsService` (through `src/hooks/useBodyMetrics.ts`).
The service interface and `BodyMetricsError` are in `src/api/bodyMetrics.types.ts`; the
app types (`BodyMetric`, `Units`) are in `src/types/bodyMetrics.ts`.

Service methods:

- `list(limit = 30)`: newest date first.
- `save({ date, weightKg, waistCm })`: one row per day; saving again on the same date
  replaces that day's weight and waist. Resolves to the saved row.
- `getUnits()`: `'metric'` or `'imperial'`; missing or null means `'imperial'`.

Hooks and query keys:

- `useBodyMetrics()`: `['body-metrics']`
- `useUnits()`: `['profile-units']`
- `useSaveWeighIn()`: saves under the device's local date (`todayLocal()`), updates the
  cached list, then invalidates `['body-metrics']` and `['ml']` (today's targets can depend
  on weight).

## Units rules

All in `src/lib/units.ts`.

- Weight is stored in **kg, rounded to 2 decimals**. Waist is stored in **cm, rounded to
  1 decimal**. Pounds and inches exist only for display and input.
- Display is one decimal with the unit: `173.0 lb`, `78.5 kg`, `32.0 in`.
- The change between two weigh-ins is worked out from the two values as shown, so the
  numbers on screen always agree (`-0.4 lb`, `+1.2 kg`, `0.0 lb`). It is shown in a
  neutral pill: up or down is not colored as good or bad.
- Input accepts `.` or `,` as the decimal mark. Anything that is not a plain number is
  rejected with a message, never read as 0.
- Plausible ranges (inclusive), in the units typed: weight 20 to 400 kg (44 to 880 lb),
  waist 20 to 300 cm (8 to 118 in).
- Unknown is null. An empty waist is saved as `null`, never 0.
- The weight box is prefilled with today's (or else the latest) saved value at one decimal. Saving it unchanged
  in kg can round the stored value to one decimal (78.47 shows as 78.5).

## Table facts (on main)

- `public.body_metrics(user_id, date DATE, weight_kg DECIMAL NOT NULL, waist_cm DECIMAL)`,
  primary key `(user_id, date)`, `CHECK (weight_kg > 0)`.
  (`20261021170748_add_body_metrics_and_readiness_checkins.sql`,
  `20261101180000_add_check_constraints.sql`)
- `user_id` defaults to `auth.uid()` (`20261115200000_default_user_id_to_auth_uid.sql`), so
  the app never sends it.
- RLS: select, insert, update and delete own rows for `authenticated`
  (`20261021171109_add_body_metrics_readiness_rls.sql`).
- Saving is `upsert(..., { onConflict: 'user_id,date' })` followed by
  `.select('date, weight_kg, waist_cm').single()`, so a second save on the same day
  UPDATEs the row.
- `profiles.units` is `'metric' | 'imperial' | null`, read with `.eq('id', <session user id>)`.
- DECIMAL may arrive as a number or a numeric string; both are parsed. Non-finite becomes
  null. A row with no usable weight is an error ("A saved weigh-in could not be shown."),
  never shown as 0.

Errors shown to people (never raw server text):

| Situation                                       | Message                                                                                              |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| No session on save, or 42501 / 23502 / PGRST301 | Sign in to save your weight.                                                                         |
| No session on list                              | Sign in to see your weigh-ins.                                                                       |
| Any other save error                            | Your weigh-in could not be saved.                                                                    |
| Any other list error                            | Your weigh-ins could not be loaded.                                                                  |
| Profile read fails                              | Your units could not be loaded. (the form is not shown, so a weight is never saved in guessed units) |

With no session, `getUnits()` returns `'imperial'` without a query.

## What mock mode does

- Weigh-ins are saved in AsyncStorage on **this device only**
  (`form.mock.body_metrics.v1`); they survive restarts but are not in the user's account
  and not shared across devices. No sample data is seeded.
- Units come from a device-only preference (`form.mock.units.v1`, default `'imperial'`).
  Nothing in the app sets it yet.
- It never touches the network or Supabase, and needs no sign-in.
- The screen shows a "Sample data" notice saying weigh-ins are saved on this device only.
- Saves are serialized, and a second save on the same date replaces the first, like the
  table.

## Not verified

- No real Supabase write or read has been run: that needs a signed-in user, and the app's
  sign-in is still mock. The Supabase service is tested only against a fake client.
- That the upsert on `(user_id, date)` works when `user_id` is omitted and filled by the
  `auth.uid()` default on the live project (it relies on the default being applied before
  the conflict check, which is how Postgres handles INSERT ... ON CONFLICT).
- That `20261115200000_default_user_id_to_auth_uid.sql` is applied to the live project.
- The look of the screen on a device, in light or dark mode. Nothing has been checked in
  the Simulator; the new token values were sampled by eye from the WIP frame.
- Whether "today" should follow `profiles.timezone` instead of the device's local day (the
  same open question as food logging, see BACKEND_HANDOFF.md).
