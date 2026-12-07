import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, SegmentedPill, type PillOption } from '@/components';
import { RoundBackButton } from '@/components/food';
import { ExerciseCard } from '@/components/train/ExerciseCard';
import { RestTimer, type Rest } from '@/components/train/RestTimer';
import { useDiscardWorkout, useFinishWorkout, useWorkout } from '@/hooks/useWorkouts';
import { formatClock } from '@/lib/setTable';
import { workoutMinutes } from '@/lib/training';
import { useTheme } from '@/theme';

// how hard the whole session felt, 1 to 10, asked before finishing. optional
const RPE_OPTIONS: PillOption<string>[] = Array.from({ length: 10 }, (_, n) => ({
  value: String(n + 1),
  label: String(n + 1),
}));

/** Minutes and seconds since the first set, ticking. */
function Elapsed({ since }: { since: number | null }) {
  const { colors, typography } = useTheme();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <Text
      style={[typography.label, { color: colors.textSecondary, fontVariant: ['tabular-nums'] }]}
    >
      {since === null ? 'Not started' : formatClock((now - since) / 1000)}
    </Text>
  );
}

// The workout on one screen, Strong style: every exercise with its set table, last session's
// numbers beside each set, a rest timer after each check, and finish at the bottom.
export default function WorkoutLogScreen() {
  const { colors, spacing, radii, typography } = useTheme();
  const { workoutId, focus } = useLocalSearchParams<{ workoutId?: string; focus?: string }>();
  const { data: workout, isPending, error, refetch } = useWorkout(workoutId);
  const finish = useFinishWorkout();
  const discard = useDiscardWorkout();
  const [rpe, setRpe] = useState<string | null>(null);
  const [rest, setRest] = useState<Rest | null>(null);

  // open scrolled to the exercise tapped on the Train tab
  const scroller = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const scrolled = useRef(false);
  const onCardLayout = useCallback(
    (id: string, y: number) => {
      if (scrolled.current || id !== focus) return;
      scrolled.current = true;
      scroller.current?.scrollTo({ y: Math.max(0, y - spacing.md), animated: false });
    },
    [focus, spacing.md],
  );

  const startRest = useCallback(
    (seconds: number) => setRest({ endsAt: Date.now() + seconds * 1000, total: seconds }),
    [],
  );

  if (isPending)
    return <ActivityIndicator accessibilityLabel="Loading workout" style={{ marginTop: 80 }} />;
  if (error || !workout) {
    return (
      <SafeAreaView style={{ flex: 1, padding: spacing.lg, gap: spacing.md }}>
        <RoundBackButton onPress={() => router.back()} />
        <Text style={[typography.body, { color: colors.danger }]}>
          {error?.message ?? 'This workout could not be found.'}
        </Text>
        {error ? <Button title="Retry" variant="secondary" onPress={() => refetch()} /> : null}
      </SafeAreaView>
    );
  }

  const setTimes = workout.exercises.flatMap((e) =>
    e.sets.map((s) => new Date(s.logged_at).getTime()),
  );
  const startedAt = setTimes.length ? Math.min(...setTimes) : null;
  const setCount = workout.exercises.reduce((n, e) => n + e.sets.length, 0);
  const finished = workout.duration_minutes !== null;

  const doFinish = () =>
    finish.mutate(
      {
        id: workout.id,
        durationMinutes: workoutMinutes(workout),
        rpe: rpe === null ? null : Number(rpe),
      },
      {
        onSuccess: () =>
          router.replace({ pathname: '/workout-summary', params: { workoutId: workout.id } }),
      },
    );

  const confirmDiscard = () =>
    Alert.alert('Discard this workout?', 'Every set in it is deleted. This can’t be undone.', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => discard.mutate(workout.id, { onSuccess: () => router.back() }),
      },
    ]);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.headerLog }}>
      <View
        style={{
          width: '90%',
          alignSelf: 'center',
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingBottom: spacing.md,
        }}
      >
        <RoundBackButton onPress={() => router.back()} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[typography.navTitle, { color: colors.text }]}>
            {workout.name ?? 'Workout'}
          </Text>
          <View style={{ flexDirection: 'row' }}>
            {finished ? (
              <Text style={[typography.label, { color: colors.textSecondary }]}>
                Finished in {workout.duration_minutes} min
              </Text>
            ) : (
              <Elapsed since={startedAt} />
            )}
            <Text style={[typography.label, { color: colors.textSecondary }]}>
              {' · '}
              {setCount === 1 ? '1 set' : `${setCount} sets`}
            </Text>
          </View>
        </View>
        {!finished ? (
          <Pressable
            onPress={doFinish}
            disabled={setCount === 0 || finish.isPending}
            accessibilityRole="button"
            accessibilityLabel="Finish workout"
            style={({ pressed }) => ({
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.sm,
              borderRadius: radii.pill,
              backgroundColor: setCount === 0 ? colors.surfaceMuted : colors.progressGood,
              opacity: pressed || finish.isPending ? 0.8 : 1,
            })}
          >
            <Text
              style={[
                typography.subhead,
                { color: setCount === 0 ? colors.textMuted : colors.onPrimary },
              ]}
            >
              {finish.isPending ? 'Saving…' : 'Finish'}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <View
        style={{
          flex: 1,
          backgroundColor: colors.surface,
          borderTopLeftRadius: radii.sheet,
          borderTopRightRadius: radii.sheet,
        }}
      >
        <ScrollView
          ref={scroller}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={{
            width: '90%',
            alignSelf: 'center',
            paddingTop: spacing.xl,
            paddingBottom: 140,
            gap: spacing.xl,
          }}
        >
          {workout.exercises.map((exercise) => (
            <ExerciseCard
              key={exercise.id}
              exercise={exercise}
              workoutId={workout.id}
              finished={finished}
              onRest={startRest}
              onLayout={(y) => onCardLayout(exercise.id, y)}
            />
          ))}

          <Button
            title="Add exercise"
            variant="softOutline"
            onPress={() => router.push('/choose-exercise')}
          />

          {!finished && setCount > 0 ? (
            <View style={{ gap: spacing.xs }}>
              <Text style={[typography.label, { color: colors.text, fontWeight: '700' }]}>
                How hard was today?{' '}
                <Text style={{ color: colors.textSecondary, fontWeight: '500' }}>(optional)</Text>
              </Text>
              <SegmentedPill
                options={RPE_OPTIONS}
                selected={rpe}
                onSelect={(value) => setRpe(rpe === value ? null : value)}
                accessibilityLabel="Session effort, 1 is very easy, 10 is max effort"
                height={36}
              />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>Very easy</Text>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  Max effort
                </Text>
              </View>
              {finish.error ? (
                <Text style={[typography.label, { color: colors.danger }]}>
                  {finish.error.message}
                </Text>
              ) : null}
            </View>
          ) : null}

          {!finished ? (
            <Pressable
              onPress={confirmDiscard}
              accessibilityRole="button"
              style={{ alignSelf: 'center' }}
            >
              <Text style={[typography.label, { color: colors.danger }]}>Discard workout</Text>
            </Pressable>
          ) : null}
        </ScrollView>

        {rest ? <RestTimer rest={rest} onChange={setRest} /> : null}
      </View>
    </SafeAreaView>
  );
}
