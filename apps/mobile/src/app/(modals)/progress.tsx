import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { BODY_METRICS_DATA_SOURCE, BodyMetricsError } from '@/api/bodyMetrics';
import { FoodServiceError } from '@/api/foods';
import { Button, Card, ErrorState, LoadingState } from '@/components';
import {
  LineChart,
  ProgressDataSourceNotice,
  RangeControl,
  StreakGrid,
  WeightChangePill,
} from '@/components/body';
import { FoodSheetScreen, softShadow } from '@/components/food';
import { useActiveDays } from '@/hooks/useActiveDays';
import { useUnits } from '@/hooks/useBodyMetrics';
import { useLoadSampleHistory, useWeighInHistory } from '@/hooks/useProgress';
import { addDays, formatShortDate, todayLocal } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import {
  RANGE_DAYS,
  last28,
  latestWeighIn,
  pointsInRange,
  rangeFor,
  streak,
  trackingSince,
  weightChange,
  type RangeKind,
} from '@/lib/progress';
import { formatWeightChange, weightInUnits, weightUnitLabel } from '@/lib/units';
import type { BodyMetric, Units } from '@/types/bodyMetrics';
import { useTheme } from '@/theme';

const SPOKEN_UNIT = { lb: 'pounds', kg: 'kilograms' } as const;
const RANGE_PHRASE: Record<RangeKind, string> = {
  week: 'this week',
  month: 'this month',
  year: 'this year',
};
/** Food activity is read for a year (plus today), so a long streak is counted in full. */
const ACTIVITY_DAYS = 366;

/** Only our own errors carry a message written for people; anything else gets `fallback`. */
function safeMessage(error: unknown, fallback: string): string {
  return errorMessage(
    error instanceof BodyMetricsError || error instanceof FoodServiceError ? error : null,
    fallback,
  );
}

/** One sentence for VoiceOver describing the chart. `points` is oldest first, not empty. */
function chartSummary(points: readonly BodyMetric[], units: Units, days: number): string {
  const unit = SPOKEN_UNIT[weightUnitLabel(units)];
  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (points.length === 1) {
    return `Weight ${weightInUnits(first.weightKg, units).toFixed(1)} ${unit} on ${formatShortDate(first.date)}`;
  }
  return (
    `Weight from ${weightInUnits(first.weightKg, units).toFixed(1)} to ` +
    `${weightInUnits(last.weightKg, units).toFixed(1)} ${unit} over the last ${days} days`
  );
}

// Progress: weight trend and an activity streak, after Christian's "progress" frame, on the
// shared food sheet (cream header, round back button, white sheet). Opened from the Body card
// on Profile with router.push('/progress'). Not built from the frame: the goal line (no goal
// weight in profiles), the water cards (no water table), the chart pages and the metric
// dropdown. See docs/PROGRESS.md.
export default function ProgressModal() {
  const { colors, spacing, typography } = useTheme();
  const [kind, setKind] = useState<RangeKind>('month');
  const today = todayLocal();
  const units = useUnits();
  const history = useWeighInHistory();
  const food = useActiveDays(addDays(today, -(ACTIVITY_DAYS - 1)), today);
  const sample = useLoadSampleHistory();

  const rows = history.data ?? [];
  const since = trackingSince(rows);
  const unitSystem = units.data;

  let weight;
  if (units.isPending || history.isPending) {
    weight = <LoadingState label="Loading weigh-ins…" />;
  } else if (units.isError || !unitSystem) {
    weight = (
      <ErrorState
        message={safeMessage(units.error, 'Your units could not be loaded.')}
        onRetry={() => void units.refetch()}
      />
    );
  } else if (history.isError) {
    weight = (
      <ErrorState
        message={safeMessage(history.error, 'Your weigh-ins could not be loaded.')}
        onRetry={() => void history.refetch()}
      />
    );
  } else if (rows.length === 0) {
    weight = (
      <View style={{ gap: spacing.md }}>
        <Text style={[typography.body, { color: colors.text, textAlign: 'center' }]}>
          Log your first weigh-in to see your trend.
        </Text>
        <Button title="Log weigh-in" variant="soft" onPress={() => router.push('/weigh-in')} />
        {BODY_METRICS_DATA_SOURCE === 'mock' ? (
          <View style={{ gap: spacing.xs }}>
            <Button
              title={sample.isPending ? 'Loading sample history…' : 'Load sample history'}
              accessibilityLabel="Load sample history"
              variant="softOutline"
              disabled={sample.isPending}
              onPress={() => sample.mutate()}
            />
            <Text style={[typography.caption, { color: colors.textMuted, textAlign: 'center' }]}>
              Sample data, saved on this device only
            </Text>
            {sample.isError ? (
              <Text
                accessibilityRole="alert"
                style={[typography.body, { color: colors.danger, textAlign: 'center' }]}
              >
                {safeMessage(sample.error, 'Sample history could not be loaded.')}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  } else {
    const range = rangeFor(kind, today);
    const points = pointsInRange(rows, range);
    const latest = latestWeighIn(rows)!;
    const unit = weightUnitLabel(unitSystem);
    const change = weightChange(points);
    const value = weightInUnits(latest.weightKg, unitSystem).toFixed(1);
    weight = (
      <View style={{ gap: spacing.md }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: spacing.sm,
          }}
        >
          <WeightChip />
          {change !== null ? (
            <WeightChangePill
              label={`${formatWeightChange(
                points[points.length - 1]!.weightKg,
                points[0]!.weightKg,
                unitSystem,
              )} ${RANGE_PHRASE[kind]}`}
            />
          ) : null}
        </View>
        <View
          accessible
          accessibilityLabel={`Current weight ${value} ${SPOKEN_UNIT[unit]}`}
          style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs }}
        >
          <Text
            testID="current-weight"
            style={[typography.number, { color: colors.text, fontSize: 44, lineHeight: 52 }]}
          >
            {value}
          </Text>
          <Text style={[typography.heading, { color: colors.textMuted }]}>{unit}</Text>
        </View>
        {rows.length === 1 ? (
          <Text style={[typography.body, { color: colors.textMuted }]}>
            Log another weigh-in to see a trend.
          </Text>
        ) : points.length === 0 ? (
          <Text style={[typography.body, { color: colors.textMuted }]}>
            {`No weigh-ins in the last ${RANGE_DAYS[kind]} days.`}
          </Text>
        ) : (
          <LineChart
            points={points}
            accessibilityLabel={chartSummary(points, unitSystem, RANGE_DAYS[kind])}
          />
        )}
      </View>
    );
  }

  let activity;
  if (food.isPending || history.isPending) {
    activity = <LoadingState label="Loading activity…" />;
  } else if (food.isError) {
    activity = (
      <ErrorState
        message={safeMessage(food.error, 'Your activity could not be loaded.')}
        onRetry={() => void food.refetch()}
      />
    );
  } else {
    // Active = at least one food log entry or a weigh-in on that local day.
    const activeDates = [...(food.data ?? []), ...rows.map((row) => row.date)];
    const count = streak(activeDates, today);
    activity = (
      <View style={{ gap: spacing.md }}>
        <View style={{ gap: spacing.xs / 2 }}>
          <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
            {count > 0 ? `${count}-day streak` : 'No streak yet'}
          </Text>
          <Text style={[typography.label, { color: colors.textMuted }]}>Last 4 weeks</Text>
        </View>
        <StreakGrid days={last28(activeDates, today)} />
      </View>
    );
  }

  return (
    <FoodSheetScreen
      title="Progress"
      tint="headerProgress"
      onBack={() => router.back()}
      backLabel="Close"
      subtitle={since ? `Tracking since ${since}` : null}
      top={<RangeControl value={kind} onChange={setKind} />}
    >
      <ProgressDataSourceNotice />
      <Card variant="soft" style={softShadow(colors)}>
        {weight}
      </Card>
      <Card variant="soft" style={softShadow(colors)}>
        {activity}
      </Card>
    </FoodSheetScreen>
  );
}

/** The frame's "Weight" chip. Static: the metric dropdown is not built. */
function WeightChip() {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <View
      style={{
        paddingVertical: spacing.xs,
        paddingHorizontal: spacing.md,
        borderRadius: radii.pill,
        borderWidth: 2,
        borderColor: colors.chipBorder,
      }}
    >
      <Text style={[typography.label, { color: colors.text }]}>Weight</Text>
    </View>
  );
}
