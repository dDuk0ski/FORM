import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';

import { LineChart } from '@/components/body/LineChart';
import { useBodyMetrics, useUnits } from '@/hooks/useBodyMetrics';
import { useReadinessScore, useTodayCheckin } from '@/hooks/useReadiness';
import { formatWeight } from '@/lib/units';
import { useTheme } from '@/theme';

function Tile({
  children,
  onPress,
  label,
}: {
  children: React.ReactNode;
  onPress: () => void;
  label: string;
}) {
  const { colors, spacing, radii } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 120,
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

/** Latest weight and the last 30 weigh-ins; opens Progress. */
export function ProgressTile() {
  const { colors, spacing, typography } = useTheme();
  const metrics = useBodyMetrics();
  const units = useUnits();
  const rows = [...(metrics.data ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  const latest = rows[rows.length - 1];
  const weight = latest ? formatWeight(latest.weightKg, units.data ?? 'metric') : null;

  return (
    <Tile
      onPress={() => router.push(latest ? '/progress' : '/weigh-in')}
      label={weight ? `Progress, ${weight}. Open progress` : 'Progress. Add your first weigh-in'}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <SymbolView name="chart.bar.fill" size={12} tintColor={colors.chartLine} />
        <Text style={[typography.label, { color: colors.chartLine }]}>Progress</Text>
      </View>
      {weight ? (
        <>
          <Text style={{ fontSize: 22, fontWeight: '700', color: colors.text }}>{weight}</Text>
          {rows.length > 1 ? (
            <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              <LineChart points={rows} height={44} accessibilityLabel="Weight trend" />
            </View>
          ) : null}
        </>
      ) : (
        <Text style={[typography.body, { color: colors.textMuted }]}>
          Weigh in to start your trend.
        </Text>
      )}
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
      onPress={() => router.push(checkedIn ? '/train' : '/readiness-checkin')}
      label={
        checkedIn
          ? `Readiness ${score}. ${advice} Open Train`
          : "Readiness. Check in to get today's score"
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <SymbolView name="bolt.heart.fill" size={12} tintColor={colors.quickLogWorkout} />
        <Text style={[typography.label, { color: colors.quickLogWorkout }]}>Readiness</Text>
      </View>
      <Text style={{ fontSize: 22, fontWeight: '700', color: colors.text }}>
        {score > 0 ? score : '–'}
      </Text>
      <Text numberOfLines={3} style={[typography.caption, { color: colors.textMuted }]}>
        {advice}
      </Text>
    </Tile>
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
