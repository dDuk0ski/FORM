import { Pressable, Text, View } from 'react-native';

import { RANGE_KINDS, type RangeKind } from '@/lib/progress';
import { useTheme } from '@/theme';

import { softShadow } from '@/components/food';

const LABELS: Record<RangeKind, string> = { week: 'Week', month: 'Month', year: 'Year' };

/** The frame's Week / Month / Year segmented control. */
export function RangeControl({
  value,
  onChange,
}: {
  value: RangeKind;
  onChange: (kind: RangeKind) => void;
}) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        padding: spacing.xs,
        borderRadius: radii.pill,
        backgroundColor: colors.segmentTrack,
      }}
    >
      {RANGE_KINDS.map((kind) => {
        const selected = kind === value;
        return (
          <Pressable
            key={kind}
            accessibilityRole="tab"
            accessibilityLabel={LABELS[kind]}
            accessibilityState={{ selected }}
            onPress={() => onChange(kind)}
            style={[
              {
                flex: 1,
                minHeight: 44,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: radii.pill,
                backgroundColor: selected ? colors.segmentSelected : 'transparent',
              },
              selected && softShadow(colors),
            ]}
          >
            <Text
              style={[
                typography.body,
                { color: colors.text, fontWeight: selected ? '600' : '500' },
              ]}
            >
              {LABELS[kind]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
