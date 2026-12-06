import { Text, View } from 'react-native';

import { useCountUp } from '@/hooks/useCountUp';
import { formatKcalGrouped } from '@/lib/nutrition';
import { useTheme } from '@/theme';

const SEGMENTS = 60;
const SEGMENT_W = 4;
const SEGMENT_H = 12;

type CalorieRingProps = { eaten: number; target: number; size?: number };

// A ring of short segments, drawn with plain Views (no SVG library is installed). Filled
// segments show the share of the calorie target eaten; past the target the ring turns red.
// Logging food sweeps the ring and counts the number up to the new total.
export function CalorieRing({ eaten, target, size = 132 }: CalorieRingProps) {
  const { colors, typography } = useTheme();
  const shown = useCountUp(eaten);
  const fraction = target > 0 ? shown / target : 0;
  const filled = Math.round(Math.min(1, fraction) * SEGMENTS);
  const fill = fraction > 1 ? colors.progressOver : colors.progressGood;
  const radius = size / 2 - SEGMENT_H / 2;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${formatKcalGrouped(eaten)} of ${formatKcalGrouped(target)} calories eaten`}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      {Array.from({ length: SEGMENTS }, (_, i) => {
        const angle = (i / SEGMENTS) * 2 * Math.PI;
        return (
          <View
            key={i}
            style={{
              position: 'absolute',
              width: SEGMENT_W,
              height: SEGMENT_H,
              borderRadius: SEGMENT_W / 2,
              backgroundColor: i < filled ? fill : colors.ringTrack,
              left: size / 2 + radius * Math.sin(angle) - SEGMENT_W / 2,
              top: size / 2 - radius * Math.cos(angle) - SEGMENT_H / 2,
              transform: [{ rotate: `${(i / SEGMENTS) * 360}deg` }],
            }}
          />
        );
      })}
      <Text
        style={{ fontSize: 22, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] }}
      >
        {formatKcalGrouped(Math.round(shown))}
      </Text>
      <Text style={[typography.caption, { color: colors.textMuted }]}>
        of {formatKcalGrouped(target)}
      </Text>
    </View>
  );
}
