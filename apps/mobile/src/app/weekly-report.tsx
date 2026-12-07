import { router } from 'expo-router';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, ProgressBar } from '@/components';
import { RoundBackButton } from '@/components/food';
import { useUnits } from '@/hooks/useBodyMetrics';
import { useWeeklyReport } from '@/hooks/useWeeklyReport';
import { nutrientLabel } from '@/lib/dailyNutrients';
import { addDays, formatShortDate, todayLocal } from '@/lib/dates';
import { reportHeadlines } from '@/lib/insights';
import { formatKcalGrouped } from '@/lib/nutrition';
import { formatWeight } from '@/lib/units';
import { useTheme } from '@/theme';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <View
      style={{
        gap: spacing.sm,
        padding: spacing.lg,
        borderRadius: radii.xlSoft,
        borderWidth: 1,
        borderColor: colors.cardBorder,
        backgroundColor: colors.surface,
      }}
    >
      <Text accessibilityRole="header" style={[typography.sectionTitle, { color: colors.text }]}>
        {title}
      </Text>
      {children}
    </View>
  );
}

// The weekly report: the last 7 finished days. Weight trend, calorie and protein adherence,
// strength (best e1RM per lift against the week before) and nutrients averaging low.
export default function WeeklyReportScreen() {
  const { colors, spacing, radii, typography } = useTheme();
  const end = addDays(todayLocal(), -1);
  const report = useWeeklyReport(end);
  const units = useUnits().data ?? 'metric';
  const kg = (value: number) => formatWeight(value, units);
  const muted = [typography.body, { color: colors.textMuted }];
  const text = [typography.body, { color: colors.text }];

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.headerProgress }}>
      <View
        style={{ width: '90%', alignSelf: 'center', gap: spacing.sm, marginBottom: spacing.lg }}
      >
        <RoundBackButton onPress={() => router.back()} />
        <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
          Weekly report
        </Text>
        <Text style={[typography.body, { color: colors.textSecondary }]}>
          {formatShortDate(addDays(end, -6))} – {formatShortDate(end)}
        </Text>
      </View>
      <View
        style={{
          flex: 1,
          backgroundColor: colors.surfaceAlt,
          borderTopLeftRadius: radii.sheet,
          borderTopRightRadius: radii.sheet,
        }}
      >
        <ScrollView
          contentContainerStyle={{
            width: '90%',
            alignSelf: 'center',
            paddingVertical: spacing.xl,
            gap: spacing.lg,
          }}
        >
          {report.isPending ? (
            <ActivityIndicator accessibilityLabel="Loading your week" />
          ) : report.error ? (
            <View style={{ gap: spacing.md }}>
              <Text style={[typography.body, { color: colors.danger }]}>
                {report.error.message}
              </Text>
              <Button title="Retry" variant="secondary" onPress={() => void report.refetch()} />
            </View>
          ) : (
            <>
              <View style={{ gap: spacing.xs }}>
                {reportHeadlines(report.data, kg).map((line) => (
                  <Text key={line} style={text}>
                    {line}
                  </Text>
                ))}
              </View>

              <Section title="Weight">
                {report.data.weight ? (
                  <>
                    <Text style={text}>
                      Trend {kg(report.data.weight.from)} → {kg(report.data.weight.to)}
                    </Text>
                    <Text style={muted}>
                      {report.data.weight.weighIns} weigh-in
                      {report.data.weight.weighIns === 1 ? '' : 's'} this week
                    </Text>
                  </>
                ) : (
                  <Text style={muted}>Weigh in a few times a week to see your trend.</Text>
                )}
              </Section>

              <Section title="Calories">
                {report.data.calories.daysLogged ? (
                  <>
                    <Text style={text}>
                      {formatKcalGrouped(report.data.calories.average)} kcal a day on average
                      {report.data.calories.target
                        ? `, target ${formatKcalGrouped(report.data.calories.target)}`
                        : ''}
                    </Text>
                    <ProgressBar
                      tone="calories"
                      fraction={report.data.calories.onTargetDays / 7}
                      accessibilityLabel="Days on calorie target"
                    />
                    <Text style={muted}>
                      On target {report.data.calories.onTargetDays} of 7 days (within 10%),{' '}
                      {report.data.calories.daysLogged} logged
                    </Text>
                  </>
                ) : (
                  <Text style={muted}>No food logged this week.</Text>
                )}
              </Section>

              <Section title="Protein">
                {report.data.protein.daysLogged ? (
                  <>
                    <Text style={text}>
                      {report.data.protein.average} g a day on average
                      {report.data.protein.target ? `, target ${report.data.protein.target} g` : ''}
                    </Text>
                    <ProgressBar
                      tone="protein"
                      fraction={report.data.protein.hitDays / 7}
                      accessibilityLabel="Days protein target was hit"
                    />
                    <Text style={muted}>Hit on {report.data.protein.hitDays} of 7 days</Text>
                  </>
                ) : (
                  <Text style={muted}>No food logged this week.</Text>
                )}
              </Section>

              <Section title="Strength">
                {report.data.strength.length ? (
                  report.data.strength.map((lift) => (
                    <View
                      key={lift.exercise}
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        gap: spacing.md,
                      }}
                    >
                      <Text style={[text, { flex: 1 }]}>{lift.exercise}</Text>
                      <Text style={muted}>
                        e1RM {kg(lift.best)}
                        {lift.changePct !== null
                          ? ` · ${lift.changePct > 0 ? '+' : ''}${lift.changePct}%`
                          : ' · new'}
                      </Text>
                    </View>
                  ))
                ) : (
                  <Text style={muted}>No sets logged this week.</Text>
                )}
              </Section>

              <Section title="Nutrients">
                {report.data.lowNutrients.length ? (
                  report.data.lowNutrients.map((n) => (
                    <View key={n.code} style={{ gap: spacing.xs }}>
                      <Text style={text}>
                        {nutrientLabel(n.code)[0]!.toUpperCase() + nutrientLabel(n.code).slice(1)}{' '}
                        averaged {n.pct}% of its daily value
                      </Text>
                      <ProgressBar
                        tone="calories"
                        fraction={n.pct / 100}
                        accessibilityLabel={`${nutrientLabel(n.code)} share of daily value`}
                      />
                    </View>
                  ))
                ) : (
                  <Text style={muted}>
                    Nothing averaging low this week (needs at least 3 logged days).
                  </Text>
                )}
              </Section>
            </>
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}
