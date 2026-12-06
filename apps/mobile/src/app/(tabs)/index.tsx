import { router } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';

import { Button, Card, Row, Screen, StatTile } from '@/components';
import { CookingBar } from '@/components/cook';
import { GapCloserCard } from '@/components/food';
import { useToday } from '@/hooks/useToday';
import { formatGrams, formatKcalGrouped } from '@/lib/nutrition';
import { useTheme } from '@/theme';
import type { TodayResponse } from '@/types/api';

// Today: targets, consumed, remaining and readiness from GET /today.
// TODO(Today): readiness check-in (sleep_h, soreness, stress) -> readiness_checkins.
// TODO(Today): daily weigh-in -> body_metrics; show protein_split, micronutrient_flags.
export default function TodayScreen() {
  const { colors, typography } = useTheme();
  const { data, isPending, error, refetch } = useToday();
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
        <TodaySummary data={data} />
      )}
      <CookingBar />
      {data ? <GapCloserCard remaining={data.remaining} /> : null}
      <Button title="Log food" onPress={() => router.push('/log-food')} />
    </Screen>
  );
}

/**
 * Targets, eaten and what is left. A negative "left" is shown as how far over the target the
 * day is, never as a minus number.
 */
function TodaySummary({ data }: { data: TodayResponse }) {
  const { colors, spacing, typography } = useTheme();
  const kcalOver = Math.round(data.remaining.kcal) < 0;
  const proteinOver = Number(formatGrams(data.remaining.protein_g)) < 0;
  return (
    <Card>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <StatTile
          label={kcalOver ? 'Over by' : 'Calories left'}
          value={formatKcalGrouped(Math.abs(data.remaining.kcal))}
          unit="kcal"
          tone={kcalOver ? 'over' : 'default'}
          singleLine
        />
        <StatTile label="Readiness" value={data.readiness.score} />
      </View>
      <Row label="Target" value={`${formatKcalGrouped(data.targets.kcal)} kcal`} />
      <Row label="Eaten" value={`${formatKcalGrouped(data.consumed.kcal)} kcal`} />
      <Row
        label={proteinOver ? 'Protein over' : 'Protein left'}
        value={`${formatGrams(Math.abs(data.remaining.protein_g))} g`}
      />
      <Text style={[typography.caption, { color: colors.textMuted }]}>{data.rationale}</Text>
    </Card>
  );
}
