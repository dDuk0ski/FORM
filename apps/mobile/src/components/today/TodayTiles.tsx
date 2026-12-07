import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useBodyMetrics, useUnits } from '@/hooks/useBodyMetrics';
import { useProfile } from '@/hooks/useProfile';
import { useReadinessScore, useTodayCheckin } from '@/hooks/useReadiness';
import { useSetWater, useWater, WATER_GOAL_ML, WATER_STEP_ML } from '@/hooks/useWater';
import { todayLocal } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import { DURATION, enterFade, SMOOTH } from '@/lib/motion';
import { latestWeighIn } from '@/lib/progress';
import { formatWeight } from '@/lib/units';
import {
  direction,
  formatDelta,
  paceShort,
  spanPhrase,
  spanShort,
  trendSeries,
  weightStory,
} from '@/lib/weightTrend';
import { useTheme } from '@/theme';

import { AreaSparkline } from './AreaSparkline';

function Tile({
  children,
  onPress,
  label,
  minHeight = 120,
}: {
  children: React.ReactNode;
  onPress: () => void;
  label: string;
  minHeight?: number;
}) {
  const { colors, spacing, radii } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flex: 1,
        minHeight,
        padding: spacing.md,
        gap: spacing.xs,
        borderRadius: radii.xlSoft,
        borderWidth: 1,
        borderColor: colors.cardBorder,
        backgroundColor: colors.surface,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {children}
    </Pressable>
  );
}

const DIRECTION_SYMBOL = {
  down: 'arrow.down.right',
  up: 'arrow.up.right',
  flat: 'arrow.right',
} as const;
const DIRECTION_WORD = { down: 'down', up: 'up', flat: 'level' } as const;
/** The tile tells the last four weeks. */
const TILE_WINDOW_DAYS = 28;

/**
 * The latest weigh-in with the four-week trend: which way it points (arrow and word), by how
 * much, a short verdict against the goal, and the trend as a shaded line. Opens Progress, or
 * the weigh-in sheet before the first weigh-in. One weigh-in shows no made-up line.
 */
export function ProgressTile() {
  const { colors, spacing, typography } = useTheme();
  const metrics = useBodyMetrics();
  const units = useUnits();
  const profile = useProfile();
  const unitSystem = units.data ?? 'metric';
  const rows = metrics.data ?? [];
  const latest = latestWeighIn(rows);
  const weight = latest ? formatWeight(latest.weightKg, unitSystem) : null;
  const series = trendSeries(rows);
  const goal = profile.data?.goal ?? null;
  const story = weightStory(series, goal, todayLocal(), TILE_WINDOW_DAYS);
  const way = story ? direction(story, unitSystem) : null;
  const verdict = story ? paceShort(story.pace) : '';

  let label = 'Progress. Add your first weigh-in';
  if (weight && story && way) {
    label =
      `Progress. Latest weigh-in ${weight}. Trend ${DIRECTION_WORD[way]} ` +
      `${formatDelta(Math.abs(story.changeKg), unitSystem).replace('+', '')} in ` +
      `${spanPhrase(story.days)}${verdict ? `, ${verdict.toLowerCase()}` : ''}. Opens progress`;
  } else if (weight) {
    label = `Progress, ${weight}. Weigh in tomorrow to start your trend. Opens progress`;
  }

  return (
    <Tile onPress={() => router.push(latest ? '/progress' : '/weigh-in')} label={label}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <SymbolView name="chart.line.uptrend.xyaxis" size={12} tintColor={colors.chartLine} />
        <Text style={[typography.label, { color: colors.chartLine }]}>Progress</Text>
      </View>
      {weight ? (
        <Animated.Text
          key={weight}
          entering={enterFade()}
          style={[typography.metric, { color: colors.text }]}
        >
          {weight}
        </Animated.Text>
      ) : (
        <Text style={[typography.label, { color: colors.textMuted }]}>
          Weigh in to start your trend.
        </Text>
      )}
      {story && way ? (
        <Animated.View entering={enterFade(DURATION.quick)} style={{ gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <SymbolView name={DIRECTION_SYMBOL[way]} size={12} tintColor={colors.chartLine} />
            <Text testID="progress-tile-change" style={[typography.label, { color: colors.text }]}>
              {formatDelta(story.changeKg, unitSystem)} · {spanShort(story.days)}
            </Text>
          </View>
          {verdict ? (
            <Text style={[typography.caption, { color: colors.textMuted }]}>{verdict}</Text>
          ) : null}
        </Animated.View>
      ) : weight ? (
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          Weigh in tomorrow to start your trend.
        </Text>
      ) : null}
      {series.length > 1 ? (
        <View
          style={{ marginTop: 'auto' }}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <AreaSparkline values={series.slice(-30).map((point) => point.trend)} height={36} />
        </View>
      ) : null}
    </Tile>
  );
}

/** Readiness from GET /today; opens Train. */
/**
 * Today's readiness, from the same check-in and GET /readiness as the Train card (GET /today has
 * no readiness yet). Before a check-in it asks for one and opens the check-in sheet.
 */
export function ReadinessTile() {
  const { colors, spacing, typography } = useTheme();
  const checkin = useTodayCheckin();
  const scored = useReadinessScore();
  const checkedIn = Boolean(checkin.data);
  const score = checkedIn && scored.data ? scored.data.score : 0;
  const advice = !checkedIn ? "Check in to get today's score." : (scored.data?.advice ?? '');
  return (
    <Tile
      minHeight={0}
      onPress={() => router.push(checkedIn ? '/train' : '/readiness-checkin')}
      label={
        checkedIn
          ? `Readiness ${score}. ${advice} Open Train`
          : "Readiness. Check in to get today's score"
      }
    >
      {/* one row: label, score (or the prompt), and where the tap goes */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <SymbolView name="bolt.heart.fill" size={20} tintColor={colors.quickLogWorkout} />
        <View style={{ flex: 1 }}>
          <Text style={[typography.label, { color: colors.quickLogWorkout }]}>Readiness</Text>
          <Text numberOfLines={2} style={[typography.caption, { color: colors.textMuted }]}>
            {advice}
          </Text>
        </View>
        {score > 0 ? (
          <Text style={[typography.metric, { color: colors.text }]}>{score}</Text>
        ) : null}
        <SymbolView name="chevron.right" size={12} tintColor={colors.textMuted} />
      </View>
    </Tile>
  );
}

const SEGMENTS = WATER_GOAL_ML / WATER_STEP_ML;

/**
 * The Figma's Water tile: ten pills of 250 ml toward 2.5 L and a + button. Tapping a pill sets
 * the day to that level (tapping the top filled one takes it back off). Kept on the device.
 */
export function WaterTile() {
  const { colors, spacing, radii, typography } = useTheme();
  const today = todayLocal();
  const water = useWater(today);
  const setWater = useSetWater(today);
  const ml = water.data ?? 0;
  const filled = Math.min(SEGMENTS, Math.round(ml / WATER_STEP_ML));
  // The total as of the last tap, so quick taps add up instead of each starting from the
  // value the screen last rendered.
  const latest = useRef(ml);
  useEffect(() => {
    latest.current = ml;
  }, [ml]);

  const set = (next: number) => {
    const clamped = Math.max(0, Math.min(WATER_GOAL_ML * 2, next));
    const before = latest.current;
    latest.current = clamped;
    if (clamped >= WATER_GOAL_ML && before < WATER_GOAL_ML) haptics.success();
    else haptics.tap();
    setWater.mutate(clamped);
  };

  return (
    <View
      accessible
      accessibilityLabel={`Water, ${(ml / 1000).toFixed(1)} of ${(WATER_GOAL_ML / 1000).toFixed(1)} litres`}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) =>
        set(
          latest.current +
            (event.nativeEvent.actionName === 'increment' ? WATER_STEP_ML : -WATER_STEP_ML),
        )
      }
      style={{
        flex: 1,
        minHeight: 120,
        padding: spacing.md,
        gap: spacing.sm,
        borderRadius: radii.xlSoft,
        borderWidth: 1,
        borderColor: colors.cardBorder,
        backgroundColor: colors.surface,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <SymbolView name="drop.fill" size={12} tintColor={colors.water} />
        <Text style={[typography.label, { color: colors.water }]}>Water</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <View style={{ flex: 1, flexDirection: 'row', gap: 3 }}>
          {Array.from({ length: SEGMENTS }, (_, index) => (
            <WaterPill
              key={index}
              full={index < filled}
              onPress={() =>
                set(index + 1 === filled ? index * WATER_STEP_ML : (index + 1) * WATER_STEP_ML)
              }
            />
          ))}
        </View>
        <Pressable
          onPress={() => set(latest.current + WATER_STEP_ML)}
          accessibilityRole="button"
          accessibilityLabel="Add 250 millilitres of water"
          hitSlop={8}
          style={({ pressed }) => ({
            width: 26,
            height: 26,
            borderRadius: 13,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.waterTrack,
            transform: [{ scale: pressed ? 0.9 : 1 }],
          })}
        >
          <SymbolView name="plus" size={12} weight="bold" tintColor={colors.water} />
        </Pressable>
      </View>
      <Text style={[typography.metric, { color: colors.text, marginTop: 'auto' }]}>
        {(ml / 1000).toFixed(1)}
        <Text style={[typography.label, { color: colors.textMuted }]}>
          {' '}
          / {(WATER_GOAL_ML / 1000).toFixed(1)} L
        </Text>
      </Text>
    </View>
  );
}

/** One 250 ml pill; the fill rises from the bottom when it is reached. */
function WaterPill({ full, onPress }: { full: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const level = useSharedValue(full ? 1 : 0);
  useEffect(() => {
    level.set(withTiming(full ? 1 : 0, SMOOTH));
  }, [full, level]);
  const fill = useAnimatedStyle(() => ({ transform: [{ scaleY: level.get() }] }));
  return (
    <Pressable onPress={onPress} hitSlop={4} style={{ flex: 1, height: 22 }}>
      <View
        style={{
          flex: 1,
          borderRadius: 4,
          overflow: 'hidden',
          backgroundColor: colors.waterTrack,
          justifyContent: 'flex-end',
        }}
      >
        <Animated.View
          style={[
            { height: '100%', backgroundColor: colors.water, transformOrigin: 'bottom' },
            fill,
          ]}
        />
      </View>
    </Pressable>
  );
}

/** Opens the weekly report. */
export function WeeklyReportLink() {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <Pressable
      onPress={() => router.push('/weekly-report')}
      accessibilityRole="button"
      accessibilityLabel="Weekly report"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radii.xlSoft,
        backgroundColor: colors.headerProgress,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <SymbolView name="calendar" size={20} tintColor={colors.chartLine} />
      <View style={{ flex: 1 }}>
        <Text style={[typography.label, { color: colors.text }]}>Weekly report</Text>
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          Weight, calories, protein, strength and nutrients for the last 7 days
        </Text>
      </View>
      <SymbolView name="chevron.right" size={14} tintColor={colors.textMuted} />
    </Pressable>
  );
}
