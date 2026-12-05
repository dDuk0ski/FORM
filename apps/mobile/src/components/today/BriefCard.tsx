import { SymbolView } from 'expo-symbols';
import { Text, View } from 'react-native';

import type { BriefChip } from '@/lib/today';
import { useTheme } from '@/theme';

/** "Today's brief": why the targets are what they are, what to aim for, and what to watch. */
export function BriefCard({ lines, chips }: { lines: string[]; chips: BriefChip[] }) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: radii.xlSoft,
        padding: spacing.lg,
        gap: spacing.sm,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <SymbolView name="sparkle" size={14} tintColor={colors.link} />
        <Text style={[typography.label, { color: colors.link }]}>Today&apos;s brief</Text>
      </View>
      {lines.map((line) => (
        <Text key={line} style={[typography.body, { color: colors.text }]}>
          {line}
        </Text>
      ))}
      {chips.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {chips.map((chip) => (
            <View
              key={chip.key}
              style={{
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.xs,
                borderRadius: radii.pill,
                backgroundColor:
                  chip.tone === 'expiry' ? colors.briefChipExpiry : colors.briefChipNutrient,
              }}
            >
              <Text
                style={[
                  typography.caption,
                  {
                    fontWeight: '600',
                    color:
                      chip.tone === 'expiry'
                        ? colors.onBriefChipExpiry
                        : colors.onBriefChipNutrient,
                  },
                ]}
              >
                {chip.label}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
