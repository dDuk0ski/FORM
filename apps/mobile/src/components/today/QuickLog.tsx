import { router, type Href } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';

import { useTheme, type ColorTokens } from '@/theme';

type Action = { label: string; icon: SFSymbol; color: keyof ColorTokens; href: Href };

const ACTIONS: Action[] = [
  { label: 'Meal', icon: 'fork.knife', color: 'quickLogMeal', href: '/log-food' },
  { label: 'Weigh in', icon: 'scalemass.fill', color: 'quickLogWeighIn', href: '/weigh-in' },
  { label: 'Workout', icon: 'dumbbell.fill', color: 'quickLogWorkout', href: '/train' },
];

export function QuickLog() {
  const { colors, spacing, typography } = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
        Quick log
      </Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
        {ACTIONS.map((action) => (
          <Pressable
            key={action.label}
            onPress={() => router.push(action.href)}
            accessibilityRole="button"
            accessibilityLabel={`Log ${action.label.toLowerCase()}`}
            style={({ pressed }) => ({
              alignItems: 'center',
              gap: spacing.xs,
              opacity: pressed ? 0.7 : 1,
            })}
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
          </Pressable>
        ))}
      </View>
    </View>
  );
}
