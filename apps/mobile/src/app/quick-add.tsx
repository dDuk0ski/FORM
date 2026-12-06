import { router, type Href } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { PressableScale } from '@/components/motion';
import { useWorkoutShortcut } from '@/hooks/useNextExercise';
import { useSetWater, useWater, WATER_STEP_ML } from '@/hooks/useWater';
import { todayLocal } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import { useTheme, type ColorTokens } from '@/theme';

type Action = { label: string; icon: SFSymbol; color: keyof ColorTokens; go: Href };

/**
 * Quick add, the sheet behind the tab bar's +: everything you log in a day, one tap each.
 * Water adds a glass in place; the rest open their screen in place of this sheet.
 */
export default function QuickAddSheet() {
  const { colors, spacing, radii, typography } = useTheme();
  const workout = useWorkoutShortcut();
  const today = todayLocal();
  const water = useWater(today);
  const setWater = useSetWater(today);

  const actions: Action[] = [
    { label: 'Meal', icon: 'fork.knife', color: 'quickLogMeal', go: '/log-food' },
    { label: 'Weigh in', icon: 'scalemass.fill', color: 'quickLogWeighIn', go: '/weigh-in' },
    { label: 'Workout', icon: 'dumbbell.fill', color: 'quickLogWorkout', go: workout },
    { label: 'Check in', icon: 'heart.fill', color: 'readiness', go: '/readiness-checkin' },
  ];

  return (
    <View style={{ padding: spacing.xl, gap: spacing.lg }}>
      <Text
        accessibilityRole="header"
        style={[typography.heading, { color: colors.text, fontWeight: '700' }]}
      >
        Quick add
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
        {actions.map((action, index) => (
          <Animated.View
            key={action.label}
            entering={FadeInDown.delay(index * 50)
              .springify()
              .damping(16)}
            style={{ width: '47%' }}
          >
            <PressableScale
              haptic
              onPress={() => router.replace(action.go)}
              accessibilityRole="button"
              accessibilityLabel={`Log ${action.label.toLowerCase()}`}
              style={{
                height: 92,
                padding: spacing.md,
                justifyContent: 'space-between',
                borderRadius: radii.xlSoft,
                backgroundColor: colors.surfaceMuted,
              }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors[action.color],
                }}
              >
                <SymbolView name={action.icon} size={17} tintColor={colors.onQuickLog} />
              </View>
              <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>
                {action.label}
              </Text>
            </PressableScale>
          </Animated.View>
        ))}
      </View>
      <Animated.View entering={FadeInDown.delay(220).springify().damping(16)}>
        <PressableScale
          onPress={() => {
            haptics.tap();
            setWater.mutate((water.data ?? 0) + WATER_STEP_ML);
          }}
          accessibilityRole="button"
          accessibilityLabel="Add a glass of water"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            padding: spacing.md,
            borderRadius: radii.xlSoft,
            backgroundColor: colors.waterTrack,
          }}
        >
          <SymbolView name="drop.fill" size={20} tintColor={colors.water} />
          <Text style={[typography.body, { flex: 1, color: colors.text, fontWeight: '700' }]}>
            Add a glass of water
          </Text>
          <Text style={[typography.label, { color: colors.textSecondary }]}>
            {((water.data ?? 0) / 1000).toFixed(1)} L today
          </Text>
        </PressableScale>
      </Animated.View>
    </View>
  );
}
