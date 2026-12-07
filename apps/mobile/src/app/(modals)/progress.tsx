import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { BODY_METRICS_DATA_SOURCE, BodyMetricsError } from '@/api/bodyMetrics';
import { FoodServiceError } from '@/api/foods';
import { Button, Card, ErrorState, LoadingState } from '@/components';
import { ProgressDataSourceNotice, RangeControl } from '@/components/body';
import { FoodSheetScreen, softShadow } from '@/components/food';
import { CalendarLegend, ConsistencyCalendar, LiftRecord, TrendChart } from '@/components/progress';
import { useActiveDays } from '@/hooks/useActiveDays';
import { useUnits } from '@/hooks/useBodyMetrics';
import { useProfile } from '@/hooks/useProfile';
import { useLoadSampleHistory, useTrainingHistory, useWeighInHistory } from '@/hooks/useProgress';
import {
  consistencyCalendar,
  currentStreak,
  elapsedDays,
  kindCounts,
  longestStreak,
  anyActive,
  streakHeadline,
  streakNote,
  type ActivityDates,
} from '@/lib/consistency';
import { addDays, formatShortDate, todayLocal } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { enterFade, enterUp } from '@/lib/motion';
import { RANGE_DAYS, latestWeighIn, trackingSince, type RangeKind } from '@/lib/progress';
import { strengthHighlights } from '@/lib/strengthHistory';
import { formatWeight, weightInUnits, weightUnitLabel } from '@/lib/units';
import {
  direction,
  projection,
  storyLine,
  trendSeries,
  weightStory,
  type ProjectionPoint,
  type TrendPoint,
} from '@/lib/weightTrend';
import type { Units } from '@/types/bodyMetrics';
import type { Goal } from '@/types/setup';
import { useTheme } from '@/theme';

const SPOKEN_UNIT = { lb: 'pounds', kg: 'kilograms' } as const;
const GOAL_LABEL: Record<Goal, string> = {
  lose: 'Goal: lose weight',
  maintain: 'Goal: maintain',
  gain: 'Goal: gain weight',
};
const DIRECTION_SYMBOL = {
  down: 'arrow.down.right',
  up: 'arrow.up.right',
  flat: 'arrow.right',
} as const;
/** Food activity is read for a year (plus today), so a long streak is counted in full. */
const ACTIVITY_DAYS = 366;
/** Delay between the cards arriving, ms. */
const STAGGER = 60;

/** Only our own errors carry a message written for people; anything else gets `fallback`. */
function safeMessage(error: unknown, fallback: string): string {
  return errorMessage(
    error instanceof BodyMetricsError || error instanceof FoodServiceError ? error : null,
    fallback,
  );
}

/** One sentence for VoiceOver describing the chart. `series` is oldest first, not empty. */
function chartSummary(
  series: readonly TrendPoint[],
  band: readonly ProjectionPoint[],
  units: Units,
  days: number,
): string {
  const unit = SPOKEN_UNIT[weightUnitLabel(units)];
  const value = (kg: number) => weightInUnits(kg, units).toFixed(1);
  const first = series[0]!;
  const last = series[series.length - 1]!;
  if (series.length === 1) {
    return `Weight ${value(first.raw)} ${unit} on ${formatShortDate(first.date)}`;
  }
  const end = band[band.length - 1];
  return (
    `Trend weight from ${value(first.trend)} to ${value(last.trend)} ${unit} over the last ${days} days` +
    (end
      ? `. If this pace holds, about ${value(end.mid)} ${unit} by ${formatShortDate(end.date)}`
      : '')
  );
}

// Progress: the weight trend told as a story against the goal, consistency as a streak and a
// six-week calendar, and records per main lift. On the shared food sheet (cream header, round
// back button, white sheet). Opened from the Progress tile on Today and the Body card on
// Profile with router.push('/progress').
export default function ProgressModal() {
  const { colors } = useTheme();
  const [kind, setKind] = useState<RangeKind>('month');
  const today = todayLocal();
  const units = useUnits();
  const history = useWeighInHistory();
  const since = trackingSince(history.data ?? []);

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
      <Animated.View entering={enterUp(0)}>
        <Card variant="soft" style={softShadow(colors)}>
          <WeightSection kind={kind} today={today} units={units} history={history} />
        </Card>
      </Animated.View>
      <Animated.View entering={enterUp(STAGGER)}>
        <Card variant="soft" style={softShadow(colors)}>
          <ConsistencySection today={today} weighIns={history} />
        </Card>
      </Animated.View>
      <Animated.View entering={enterUp(STAGGER * 2)}>
        <Card variant="soft" style={softShadow(colors)}>
          <RecordsSection today={today} units={units.data} />
        </Card>
      </Animated.View>
    </FoodSheetScreen>
  );
}

function SectionHeader({ title, aside }: { title: string; aside?: ReactNode }) {
  const { colors, spacing, typography } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: spacing.sm,
      }}
    >
      <Text accessibilityRole="header" style={[typography.eyebrow, { color: colors.textMuted }]}>
        {title.toUpperCase()}
      </Text>
      {aside}
    </View>
  );
}

function GoalChip({ goal }: { goal: Goal }) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <View
      testID="goal-chip"
      style={{
        paddingVertical: spacing.xs / 2,
        paddingHorizontal: spacing.sm,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.chipBorder,
      }}
    >
      <Text style={[typography.caption, { color: colors.text }]}>{GOAL_LABEL[goal]}</Text>
    </View>
  );
}

function WeightSection({
  kind,
  today,
  units,
  history,
}: {
  kind: RangeKind;
  today: string;
  units: ReturnType<typeof useUnits>;
  history: ReturnType<typeof useWeighInHistory>;
}) {
  const { colors, spacing, typography } = useTheme();
  const profile = useProfile();
  const sample = useLoadSampleHistory();
  const goal = profile.data?.goal ?? null;
  const rows = history.data ?? [];
  const unitSystem = units.data;

  // Wait for the goal too, so the story never changes its verdict as the profile arrives.
  if (units.isPending || history.isPending || profile.isPending) {
    return <LoadingState label="Loading weigh-ins…" />;
  }
  if (units.isError || !unitSystem) {
    return (
      <ErrorState
        message={safeMessage(units.error, 'Your units could not be loaded.')}
        onRetry={() => void units.refetch()}
      />
    );
  }
  if (history.isError) {
    return (
      <ErrorState
        message={safeMessage(history.error, 'Your weigh-ins could not be loaded.')}
        onRetry={() => void history.refetch()}
      />
    );
  }

  const header = (
    <SectionHeader title="Weight trend" aside={goal ? <GoalChip goal={goal} /> : undefined} />
  );

  if (rows.length === 0) {
    return (
      <View style={{ gap: spacing.md }}>
        {header}
        <Text style={[typography.body, { color: colors.text }]}>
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
  }

  const unit = weightUnitLabel(unitSystem);
  const latest = latestWeighIn(rows)!;
  const value = weightInUnits(latest.weightKg, unitSystem).toFixed(1);
  // The trend runs over every weigh-in so it has settled by the start of the range.
  const series = trendSeries(rows);
  const days = RANGE_DAYS[kind];
  const from = addDays(today, -(days - 1));
  const shown = series.filter((point) => point.date >= from);
  const story = weightStory(series, goal, today, days);
  const band = projection(series, story);
  const trendNow = series[series.length - 1]!.trend;

  const big = (
    <View style={{ gap: spacing.xs / 2 }}>
      <View
        accessible
        accessibilityLabel={`Latest weigh-in ${value} ${SPOKEN_UNIT[unit]}`}
        style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs }}
      >
        <Animated.Text
          key={value}
          entering={enterFade()}
          testID="current-weight"
          style={[typography.display, { color: colors.text }]}
        >
          {value}
        </Animated.Text>
        <Text style={[typography.heading, { color: colors.textMuted }]}>{unit}</Text>
        {story ? (
          <SymbolView
            name={DIRECTION_SYMBOL[direction(story, unitSystem)]}
            size={22}
            tintColor={colors.chartLine}
          />
        ) : null}
      </View>
      {rows.length > 1 ? (
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          {`Trend ${formatWeight(trendNow, unitSystem)}, smoothing out day-to-day swings`}
        </Text>
      ) : null}
    </View>
  );

  if (rows.length === 1) {
    return (
      <View style={{ gap: spacing.md }}>
        {header}
        {big}
        <Text style={[typography.lead, { color: colors.text }]}>That’s your starting point.</Text>
        <Text style={[typography.body, { color: colors.textMuted }]}>
          Weigh in again tomorrow and your trend begins. A few mornings in, it shows which way
          you’re heading.
        </Text>
        <Button title="Weigh in" variant="soft" onPress={() => router.push('/weigh-in')} />
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.md }}>
      {header}
      {big}
      {story ? (
        <Animated.Text
          key={`${kind}-${story.changeKg}-${story.pace}`}
          entering={enterFade()}
          testID="weight-story"
          style={[typography.lead, { color: colors.text }]}
        >
          {storyLine(story, goal, unitSystem)}
        </Animated.Text>
      ) : null}
      {shown.length === 0 ? (
        <Text style={[typography.body, { color: colors.textMuted }]}>
          {`No weigh-ins in the last ${days} days.`}
        </Text>
      ) : (
        <>
          <TrendChart
            key={kind}
            series={shown}
            band={band}
            accessibilityLabel={chartSummary(shown, band, unitSystem, days)}
          />
          <ChartKey projected={band.length > 0} />
        </>
      )}
    </View>
  );
}

/** What the line, the dots and the band are, in words. */
function ChartKey({ projected }: { projected: boolean }) {
  const { colors, spacing, typography } = useTheme();
  const item = (mark: ReactNode, label: string) => (
    <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
      {mark}
      <Text style={[typography.caption, { color: colors.textMuted }]}>{label}</Text>
    </View>
  );
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: spacing.xs }}
    >
      {item(
        <View
          style={{ width: 14, height: 3, borderRadius: 2, backgroundColor: colors.chartLine }}
        />,
        'Trend',
      )}
      {item(
        <View
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: colors.textMuted,
            opacity: 0.45,
          }}
        />,
        'Weigh-ins',
      )}
      {projected
        ? item(
            <View
              style={{ width: 14, height: 8, borderRadius: 2, backgroundColor: colors.chartFill }}
            />,
            'Next 2 weeks at this pace',
          )
        : null}
    </View>
  );
}

function ConsistencySection({
  today,
  weighIns,
}: {
  today: string;
  weighIns: ReturnType<typeof useWeighInHistory>;
}) {
  const { colors, spacing, typography } = useTheme();
  const food = useActiveDays(addDays(today, -(ACTIVITY_DAYS - 1)), today);
  const training = useTrainingHistory(today);

  if (food.isPending || weighIns.isPending) return <LoadingState label="Loading activity…" />;
  if (food.isError) {
    return (
      <ErrorState
        message={safeMessage(food.error, 'Your activity could not be loaded.')}
        onRetry={() => void food.refetch()}
      />
    );
  }

  const dates: ActivityDates = {
    food: food.data ?? [],
    training: (training.data ?? []).map((set) => set.date),
    weighIn: (weighIns.data ?? []).map((row) => row.date),
  };
  const current = currentStreak(dates, today);
  const best = longestStreak(anyActive(dates), today);
  const calendar = consistencyCalendar(dates, today);

  return (
    <View style={{ gap: spacing.md }}>
      <SectionHeader title="Consistency" />
      <View style={{ gap: spacing.xs / 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          {current > 0 ? (
            <SymbolView name="flame.fill" size={22} tintColor={colors.chartLine} />
          ) : null}
          <Animated.Text
            key={current}
            entering={enterFade()}
            testID="streak-headline"
            style={[typography.sectionTitle, { color: colors.text }]}
          >
            {streakHeadline(current)}
          </Animated.Text>
        </View>
        <Text style={[typography.body, { color: colors.textMuted }]}>
          {streakNote(current, best, today, dates)}
        </Text>
      </View>
      <ConsistencyCalendar weeks={calendar} />
      <CalendarLegend counts={kindCounts(calendar)} days={elapsedDays(calendar)} />
      {training.isError ? (
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          Training days could not be loaded, so they are not shown.
        </Text>
      ) : null}
    </View>
  );
}

function RecordsSection({ today, units }: { today: string; units: Units | undefined }) {
  const { colors, spacing, typography } = useTheme();
  const training = useTrainingHistory(today);

  let body;
  if (training.isPending || !units) {
    body = <LoadingState label="Loading lifts…" />;
  } else if (training.isError) {
    body = (
      <ErrorState
        message="Your training history could not be loaded."
        onRetry={() => void training.refetch()}
      />
    );
  } else {
    const lifts = strengthHighlights(training.data, today);
    body =
      lifts.length === 0 ? (
        <View style={{ gap: spacing.md }}>
          <Text style={[typography.body, { color: colors.textMuted }]}>
            Log a few workouts and your strongest sets show up here, lift by lift.
          </Text>
          <Button title="Go to Train" variant="softOutline" onPress={() => router.push('/train')} />
        </View>
      ) : (
        <View style={{ gap: spacing.lg }}>
          {lifts.map((lift, index) => (
            <Animated.View key={lift.exercise} entering={enterFade(index * STAGGER)}>
              <LiftRecord lift={lift} units={units} />
            </Animated.View>
          ))}
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            Estimated one-rep max from your best set each session, last 90 days.
          </Text>
        </View>
      );
  }

  return (
    <View style={{ gap: spacing.md }}>
      <SectionHeader title="Strength records" />
      {body}
    </View>
  );
}
