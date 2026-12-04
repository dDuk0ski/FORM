# Progress

The Progress screen (`src/app/(modals)/progress.tsx`) shows the weight trend and an activity
streak. It opens from the "View progress" button on Profile's Body card (`BodyActions`).

## Screen (after the "progress" frame)

It follows Christian's `progress` frame on the shared `FoodSheetScreen`: a cream header
(`headerProgress`) with the round back button ("Close"), the title "Progress" and "Tracking
since Jan 2026", then a white rounded sheet. The header holds the **Week / Month / Year**
control (`RangeControl`, Month by default). On the sheet:

- The "Sample data" notice in mock mode (`ProgressDataSourceNotice`).
- **Weight card**: a static "Weight" chip, a change pill, the current weight in large digits
  with its unit, and the line chart (`LineChart`).
- **Streak card**: "N-day streak" ("No streak yet" for 0), "Last 4 weeks" and a 4 x 7 grid
  of squares (`StreakGrid`), filled for active days. Each square has a label such as
  "Active, Mon Nov 3" or "Not active, Tue Nov 4".

## Data sources

| What          | Where it comes from                                                                                                                                                                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Weigh-ins     | `useWeighInHistory()` (`src/hooks/useProgress.ts`): `bodyMetricsService.list(366)`, key `['body-metrics', 'history', 366]`. Under `['body-metrics']`, so saving a weigh-in refreshes it. `useBodyMetrics()` keeps its 30 rows for the weigh-in screen. |
| Units         | `useUnits()`. Weights are stored in kg and converted once for display with `src/lib/units.ts` (`weightInUnits`, `formatWeightChange`).                                                                                                                 |
| Food activity | `useActiveDays(from, to)` (`src/hooks/useActiveDays.ts`), key `['food-log', 'active-days', from, to]`, for the last 366 days. Under `['food-log']`, so `refreshDerivedQueries` in `useFoodLog.ts` refreshes it after every log or remove.              |

`FoodService.activeDays(fromDate, toDate)` returns distinct local days (`YYYY-MM-DD`, oldest
first) with at least one food log entry. Soft-deleted entries do not count.

- Mock: reads the device log (`foods.mock.ts`).
- Supabase: selects `local_date` from the `food_log_entries` view between the two days and
  makes it distinct in the app (PostgREST has no `SELECT DISTINCT`). It reads 1000 rows a page
  until a short page, so Supabase's response cap cannot cut days off. RLS scopes the view to
  the signed-in user; the app sends no `user_id`.

## Rules

All dates are the device's local days (`src/lib/dates.ts`). The pure rules live in
`src/lib/progress.ts`.

- **Ranges**: the last 7 / 30 / 365 days, today included (`rangeFor`). The pill says "this
  week" / "this month" / "this year" for these rolling ranges.
- **Current weight**: the newest weigh-in, whatever the range.
- **Change**: latest minus first weigh-in inside the range, worked out from the two rounded
  values on screen. Hidden with fewer than 2 weigh-ins in the range. The pill is neutral
  (`weightChange` token) for both signs: whether a drop is good depends on the goal.
- **Tracking since**: month and year of the oldest weigh-in loaded (up to 366 rows). Hidden
  with no weigh-ins.
- **Active day**: at least one food log entry **or** a weigh-in on that local day.
- **Streak**: consecutive active days ending today. If today has no activity yet, counting
  starts at yesterday, so the streak is not shown as broken before the person logs anything
  today. Activity is read for the last 366 days, so that is the longest streak it can count.
- **Grid**: the last 28 days, today included, 7 per row, oldest first.

## Chart

`LineChart` is drawn with plain `View`s (no SVG or chart library is installed and
`package.json` is unchanged): one thin rotated `View` per pair of points, narrow translucent
bars under the line for the fill (`chartFill`), small dots (only up to 60 points, where they
stop overlapping), a larger end dot and up to 5 date labels. x is by date, so gaps between
weigh-ins show; y has 10% padding above and below, and one point or equal weights sit in the
middle. It is one accessible image with a summary such as "Weight from 82.0 to 79.4
kilograms over the last 30 days".

## States

- Loading and errors use `LoadingState` / `ErrorState`. Only the services' own messages are
  shown; anything else gets a fixed message, never the raw server text.
- No weigh-ins: "Log your first weigh-in to see your trend." and a "Log weigh-in" button that
  opens `/weigh-in`.
- One weigh-in: the number and "Log another weigh-in to see a trend."
- Weigh-ins, but none in the chosen range: the current weight and "No weigh-ins in the last 7
  days."

## Sample history (mock mode only)

With no weigh-ins in mock mode, a "Load sample history" button ("Sample data, saved on this
device only") writes 30 days of made-up weigh-ins (the 30 days before today, so today stays
free) to this device (`useLoadSampleHistory`, `src/lib/sampleHistory.ts`). Dates that already
have a weigh-in are skipped, so a real one is never overwritten. In real mode the button is
not shown and the hook refuses without writing.

## Not built (and why)

- **Goal line ("Goal 76 kg")**: `profiles` has no goal-weight column, only `goal` (lose /
  maintain / gain). Needs a database field, e.g. `profiles.goal_weight_kg`. No goal weight is
  invented in the app.
- **Water cards ("Water 1.5 / 2.5 L") and the "example" cards**: there is no water table.
  Needs a table and a product decision from Austen.
- **Chart pages (the dots under the card) and the metric dropdown**: only weight has data
  today, so the chip is a static "Weight".
- **Avatar and bottom nav bar**: part of the app shell, not this screen.
