import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useNow } from '@/hooks/useNow';
import { useRest } from '@/hooks/useRestTimer';
import { useTodayWorkout } from '@/hooks/useWorkouts';
import { currentExercise, elapsedClock, isWorkoutRunning, workoutStartedAt } from '@/lib/activeWorkout';
import { haptics } from '@/lib/haptics';
import { enterUp, exitFade, layoutMotion } from '@/lib/motion';
import { restClock } from '@/lib/rest';
import { displayName } from '@/lib/training';
import { useTheme } from '@/theme';

// past this, a finished rest stops showing "Rest's up" and the bar is just the workout clock
const REST_UP_SHOWN_S = 5 * 60;

/**
 * The workout in progress, on every tab: name, time since the first set, and the rest countdown
 * while resting. Like the Cooking bar on Today. Tap goes back to the logger at the exercise
 * being worked on. Shown from the first set until the workout is finished.
 */
export function WorkoutBar() {
  const { colors, spacing, radii, typography } = useTheme();
  const { workout } = useTodayWorkout();
  const savedRest = useRest();
  const running = isWorkoutRunning(workout);
  const now = useNow(1000, running);
  if (!running) return null;

  const started = workoutStartedAt(workout);
  const elapsed = elapsedClock(started === null ? 0 : now - started);
  const rest = savedRest?.workoutId === workout.id ? savedRest : null;
  const restLeft = rest ? rest.seconds - (now - rest.startedAt) / 1000 : null;
  const resting = restLeft !== null && restLeft > 0;
  const restUp = restLeft !== null && restLeft <= 0 && -restLeft < REST_UP_SHOWN_S;
  const exercise = currentExercise(workout);
  const name = workout.name ?? 'Workout';

  const status = resting ? `Rest ${restClock(Math.ceil(restLeft))}` : restUp ? 'Rest’s up' : elapsed;
  const a11yStatus = resting
    ? `${Math.ceil(restLeft)} seconds of rest left`
    : restUp
      ? 'rest is up'
      : `${elapsed} in`;

  return (
    <Animated.View entering={enterUp()} exiting={exitFade} layout={layoutMotion} style={{ marginHorizontal: spacing.lg, marginBottom: spacing.sm }}>
      <Pressable
        onPress={() => {
          haptics.tap();
          router.push(
            exercise
              ? { pathname: '/log-sets', params: { workoutId: workout.id, workoutExerciseId: exercise.id } }
              : '/train',
          );
        }}
        accessibilityRole="button"
        accessibilityLabel={`${name} in progress, ${a11yStatus}${exercise ? `. Opens ${displayName(exercise.exercise_name)}` : ''}`}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingVertical: spacing.sm,
          paddingHorizontal: spacing.lg,
          borderRadius: radii.pill,
          backgroundColor: colors.headerTrain,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <SymbolView name="dumbbell.fill" tintColor={colors.text} size={18} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[typography.label, { color: colors.text, fontWeight: '700' }]}>
            {name}
          </Text>
          {exercise ? (
            <Text numberOfLines={1} style={[typography.caption, { color: colors.textSecondary }]}>
              {resting || restUp ? `${elapsed} · ${displayName(exercise.exercise_name)}` : displayName(exercise.exercise_name)}
            </Text>
          ) : null}
        </View>
        <Text
          style={[
            typography.subhead,
            { color: restUp ? colors.progressGood : colors.text, fontWeight: '700', fontVariant: ['tabular-nums'] },
          ]}
        >
          {status}
        </Text>
        <SymbolView name="chevron.up" size={12} weight="bold" tintColor={colors.text} />
      </Pressable>
    </Animated.View>
  );
}
