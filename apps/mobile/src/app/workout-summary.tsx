import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components';
import { useCountUp } from '@/hooks/useCountUp';
import { useRecentWorkouts, useSetHistory, useWorkout } from '@/hooks/useWorkouts';
import { haptics } from '@/lib/haptics';
import { formatKcalGrouped } from '@/lib/nutrition';
import { recordLine, sessionRecords } from '@/lib/records';
import { summarizeWorkout } from '@/lib/workoutSummary';
import { useTheme } from '@/theme';
import { DURATION, EASE_OUT, enterUp } from '@/lib/motion';

// Shown right after Finish workout: what was done, and what went up since the last session.
// The "the app noticed" moment; Done goes back to Train.
export default function WorkoutSummaryScreen() {
  const { workoutId } = useLocalSearchParams<{ workoutId: string }>();
  const { colors, spacing, radii, typography } = useTheme();
  const current = useWorkout(workoutId);
  const recent = useRecentWorkouts();
  // The latest earlier workout, to compare against.
  const previousId = recent.data?.find(
    (workout) =>
      workout.id !== workoutId &&
      workout.date !== null &&
      current.data?.date != null &&
      workout.date < current.data.date,
  )?.id;
  const previous = useWorkout(previousId);
  const summary = useMemo(
    () => (current.data ? summarizeWorkout(current.data, previous.data ?? null) : null),
    [current.data, previous.data],
  );
  // personal records set today, against every earlier set of the same lifts
  const history = useSetHistory(current.data?.exercises.map((exercise) => exercise.exercise_id) ?? []);
  const records = useMemo(
    () => (current.data && history.data ? sessionRecords(current.data, history.data) : []),
    [current.data, history.data],
  );

  useEffect(() => {
    haptics.success();
  }, []);

  const volume = useCountUp(summary?.volumeLb ?? 0, 900);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.headerTrain }}>
      <View
        style={{
          flex: 1,
          width: '90%',
          alignSelf: 'center',
          gap: spacing.lg,
          paddingTop: spacing.xl,
        }}
      >
        <Animated.View entering={ZoomIn.duration(DURATION.slow).easing(EASE_OUT)} style={{ alignSelf: 'center' }}>
          <View
            style={{
              width: 88,
              height: 88,
              borderRadius: 44,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.surface,
            }}
          >
            <SymbolView name="checkmark" size={40} weight="bold" tintColor={colors.link} />
          </View>
        </Animated.View>
        <Animated.View
          entering={enterUp(80)}
          style={{ alignItems: 'center', gap: spacing.xs }}
        >
          <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
            Workout done
          </Text>
          <Text style={[typography.body, { color: colors.textSecondary }]}>
            {current.data?.name ?? 'Today'}
            {current.data?.duration_minutes ? ` · ${current.data.duration_minutes} min` : ''}
          </Text>
        </Animated.View>

        {!summary ? (
          <ActivityIndicator accessibilityLabel="Loading summary" />
        ) : (
          <>
            <Animated.View
              entering={enterUp(140)}
              style={{ flexDirection: 'row', gap: spacing.md }}
            >
              <Stat label="Exercises" value={String(summary.exercises)} />
              <Stat label="Sets" value={String(summary.sets)} />
              <Stat label="Volume" value={`${formatKcalGrouped(Math.round(volume))} lb`} />
            </Animated.View>

            <Animated.View
              entering={enterUp(200)}
              style={{
                gap: spacing.sm,
                padding: spacing.lg,
                borderRadius: radii.xlSoft,
                backgroundColor: colors.surface,
              }}
            >
              <Text style={[typography.label, { color: colors.textSecondary, fontWeight: '700' }]}>
                Since last time
              </Text>
              {summary.volumeChangeLb === null ? (
                <Text style={[typography.body, { color: colors.text }]}>
                  Your first logged session. Next time you will see what went up.
                </Text>
              ) : (
                <>
                  <Text style={[typography.body, { color: colors.text }]}>
                    {summary.volumeChangeLb >= 0
                      ? `${formatKcalGrouped(summary.volumeChangeLb)} lb more total volume`
                      : `${formatKcalGrouped(-summary.volumeChangeLb)} lb less total volume, a lighter day`}
                  </Text>
                  {summary.gains.map((gain, index) => (
                    <Animated.View
                      key={gain.name}
                      entering={enterUp(260 + index * 50)}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
                    >
                      <SymbolView
                        name="arrow.up.right"
                        size={14}
                        weight="bold"
                        tintColor={colors.link}
                      />
                      <Text
                        style={[
                          typography.body,
                          { flex: 1, color: colors.text, fontWeight: '600' },
                        ]}
                      >
                        {gain.name}
                      </Text>
                      <Text style={[typography.label, { color: colors.link, fontWeight: '700' }]}>
                        +{gain.lb} lb
                      </Text>
                    </Animated.View>
                  ))}
                </>
              )}
            </Animated.View>

            {records.length > 0 ? (
              <Animated.View
                entering={enterUp(260)}
                style={{
                  gap: spacing.sm,
                  padding: spacing.lg,
                  borderRadius: radii.xlSoft,
                  backgroundColor: colors.surface,
                }}
              >
                <Text style={[typography.label, { color: colors.textSecondary, fontWeight: '700' }]}>
                  {records.length === 1 ? 'Personal record' : 'Personal records'}
                </Text>
                {records.map((record, index) => (
                  <Animated.View
                    key={record.name}
                    entering={enterUp(300 + index * 50)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
                  >
                    <SymbolView name="trophy.fill" size={14} tintColor={colors.link} />
                    <Text style={[typography.body, { flex: 1, color: colors.text, fontWeight: '600' }]}>
                      {recordLine(record)}
                    </Text>
                  </Animated.View>
                ))}
              </Animated.View>
            ) : null}
          </>
        )}

        <View style={{ marginTop: 'auto', paddingBottom: spacing.lg }}>
          <Button title="Done" variant="soft" onPress={() => router.back()} />
        </View>
      </View>
    </SafeAreaView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label} ${value}`}
      style={{
        flex: 1,
        padding: spacing.md,
        gap: 2,
        borderRadius: radii.xlSoft,
        backgroundColor: colors.surface,
      }}
    >
      <Text style={[typography.caption, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[typography.metric, { color: colors.text }]}
      >
        {value}
      </Text>
    </View>
  );
}
