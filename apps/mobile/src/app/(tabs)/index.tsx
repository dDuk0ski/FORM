import { router } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';

import { Button, Card, DaySummaryCard, Row, Screen, StatTile } from '@/components';
import { useDailyBrief } from '@/hooks/useDailyBrief';
import { useToday } from '@/hooks/useToday';
import { useTheme } from '@/theme';

// Today: targets, consumed, remaining and readiness from GET /today.
// TODO(Today): gap closer button -> ml.gapCloser (POST /gap-closer).
// TODO(Today): readiness check-in (sleep_h, soreness, stress) -> readiness_checkins.
// TODO(Today): daily weigh-in -> body_metrics; show protein_split, micronutrient_flags.
export default function TodayScreen() {
  const { colors, spacing, typography } = useTheme();
  const { data, isPending, error, refetch } = useToday();
  // Today's brief: the on-device model's line, or the same facts written by code on phones
  // without Apple Intelligence.
  // TODO(Today): pass expiring pantry items and today's planned session once those land.
  const { data: summary } = useDailyBrief(data);
  return (
    <Screen title="Today">
      {isPending ? (
        <ActivityIndicator accessibilityLabel="Loading today" />
      ) : error ? (
        <Card>
          <Text style={[typography.body, { color: colors.danger }]}>{error.message}</Text>
          <Button title="Retry" variant="secondary" onPress={() => refetch()} />
        </Card>
      ) : (
        <>
          <Card>
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <StatTile label="Calories left" value={data.remaining.kcal} unit="kcal" />
              <StatTile label="Readiness" value={data.readiness.score} />
            </View>
            <Row label="Target" value={`${data.targets.kcal} kcal`} />
            <Row label="Eaten" value={`${data.consumed.kcal} kcal`} />
            <Row label="Protein left" value={`${data.remaining.protein_g} g`} />
            <Text style={[typography.caption, { color: colors.textMuted }]}>{data.rationale}</Text>
          </Card>
          <DaySummaryCard summary={summary} />
        </>
      )}
      <Button title="Log food" onPress={() => router.push('/log-food')} />
    </Screen>
  );
}
