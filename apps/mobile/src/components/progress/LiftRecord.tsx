import { SymbolView } from 'expo-symbols';
import { Text, View } from 'react-native';

import { AreaSparkline } from '@/components/today/AreaSparkline';
import { formatShortDate } from '@/lib/dates';
import { formatLoad, liftHeadline, liftName, type LiftHighlight } from '@/lib/strengthHistory';
import type { Units } from '@/types/bodyMetrics';
import { useTheme } from '@/theme';

/**
 * One main lift as a moment: the month's change in words ("+15 lb this month"), the best
 * estimated one-rep max and when, a "New best" tag when it was set this week, and a sparkline of
 * each session's best.
 */
export function LiftRecord({ lift, units }: { lift: LiftHighlight; units: Units }) {
  const { colors, spacing, radii, typography } = useTheme();
  const headline = liftHeadline(lift, units);
  const best = `Best ${formatLoad(lift.best.e1rmKg, units)} on ${formatShortDate(lift.best.date)}`;
  const sessions = `${lift.recentSessions} ${lift.recentSessions === 1 ? 'session' : 'sessions'} in 4 weeks`;
  const up = lift.changeKg !== null && headline.startsWith('+');
  return (
    <View
      accessible
      accessibilityLabel={`${liftName(lift.exercise)}. ${headline}. ${lift.freshRecord ? 'New best this week. ' : ''}${best} estimated one-rep max. ${sessions}.`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text
            numberOfLines={1}
            style={[typography.subhead, { color: colors.text, flexShrink: 1 }]}
          >
            {liftName(lift.exercise)}
          </Text>
          {lift.freshRecord ? (
            <View
              testID="new-best"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 2,
                paddingHorizontal: spacing.sm,
                paddingVertical: 2,
                borderRadius: radii.pill,
                backgroundColor: colors.headerProgress,
              }}
            >
              <SymbolView name="star.fill" size={10} tintColor={colors.chartLine} />
              <Text style={[typography.caption, { color: colors.text }]}>New best</Text>
            </View>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          {up ? <SymbolView name="arrow.up.right" size={14} tintColor={colors.chartLine} /> : null}
          <Text style={[typography.lead, { color: colors.text }]}>{headline}</Text>
        </View>
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          {best} · {sessions}
        </Text>
      </View>
      <View
        style={{ width: 96 }}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        {lift.sessions.length > 1 ? (
          <AreaSparkline values={lift.sessions.map((s) => s.e1rmKg)} height={40} />
        ) : null}
      </View>
    </View>
  );
}
