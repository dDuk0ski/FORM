import { router, type Href } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { Text, View } from 'react-native';

import { PressableScale } from '@/components/motion';
import { useTodayWorkout } from '@/hooks/useWorkouts';
import { useTheme, type ColorTokens } from '@/theme';

type Action = { label: string; icon: SFSymbol; color: keyof ColorTokens; href: Href };

const ACTIONS: Action[] = [
  { label: 'Meal', icon: 'fork.knife', color: 'quickLogMeal', href: '/log-food' },
  { label: 'Weigh in', icon: 'scalemass.fill', color: 'quickLogWeighIn', href: '/weigh-in' },
  { label: 'Workout', icon: 'dumbbell.fill', color: 'quickLogWorkout', href: '/train' },
];

export function QuickLog() {
  const { colors, spacing, typography } = useTheme();
  const { workout } = useTodayWorkout();
  // Workout goes straight to logging the next exercise up today; with nothing planned (or
  // everything done) it opens Train, where the plan is.
  const next = workout?.exercises.find((exercise) => exercise.sets.length === 0);
  const open = (action: Action) => {
    if (action.label === 'Workout' && workout && next) {
      router.push({
        pathname: '/log-sets',
        params: { workoutId: workout.id, workoutExerciseId: next.id },
      });
      return;
    }
    router.push(action.href);
  };
  return (
    <View style={{ gap: spacing.md }}>
      <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
        Quick log
      </Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
        {ACTIONS.map((action) => (
          <PressableScale
            key={action.label}
            haptic
            scale={0.92}
            onPress={() => open(action)}
            accessibilityRole="button"
            accessibilityLabel={`Log ${action.label.toLowerCase()}`}
            style={{ alignItems: 'center', gap: spacing.xs }}
          >
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: 26,
                backgroundColor: colors[action.color],
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <SymbolView name={action.icon} size={24} tintColor={colors.onQuickLog} />
            </View>
            <Text style={[typography.caption, { color: colors.text }]}>{action.label}</Text>
          </PressableScale>
        ))}
      </View>
    </View>
  );
}
