import { Text, View } from 'react-native';

import { useTheme } from '@/theme';

/**
 * e.g. "-2.6 kg this month". Neutral for both signs, like the weigh-in screen's pill: whether
 * a drop is good depends on the person's goal.
 */
export function WeightChangePill({ label }: { label: string }) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <View
      testID="progress-change-pill"
      style={{
        paddingVertical: spacing.xs,
        paddingHorizontal: spacing.md,
        borderRadius: radii.pill,
        backgroundColor: colors.weightChange,
      }}
    >
      <Text
        style={[
          typography.label,
          { color: colors.text, fontWeight: '600', fontVariant: ['tabular-nums'] },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}
