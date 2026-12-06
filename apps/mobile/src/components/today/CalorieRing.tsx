import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useCountUp } from '@/hooks/useCountUp';
import { formatKcalGrouped } from '@/lib/nutrition';
import { useTheme, type ColorTokens } from '@/theme';

type Ring = { eaten: number; target: number; color: keyof ColorTokens };

type CalorieRingProps = {
  eaten: number;
  target: number;
  /** The inner rings, as in the Figma: protein, then carbs. */
  protein?: { eaten: number; target: number };
  carbs?: { eaten: number; target: number };
  /** Bump to make the rings pulse once (a target was just hit). */
  pulse?: number;
  size?: number;
};

const SEGMENT_W = 4;
const SEGMENT_H = 10;
const GAP = 4;

// Concentric rings of short segments, drawn with plain Views (no SVG library is installed):
// calories outside, protein and carbs inside. Each fills to its share of the target and sweeps
// to a new value when food is logged; past the target a ring turns red.
export function CalorieRing({
  eaten,
  target,
  protein,
  carbs,
  pulse = 0,
  size = 132,
}: CalorieRingProps) {
  const { colors, typography } = useTheme();
  const shown = useCountUp(eaten);
  const rings: Ring[] = [
    { eaten, target, color: 'progressGood' },
    ...(protein ? [{ ...protein, color: 'macroProtein' as const }] : []),
    ...(carbs ? [{ ...carbs, color: 'macroCarbs' as const }] : []),
  ];

  const scale = useSharedValue(1);
  useEffect(() => {
    if (pulse === 0) return;
    scale.set(
      withSequence(
        withTiming(1.07, { duration: 160 }),
        withSpring(1, { damping: 8, stiffness: 180 }),
      ),
    );
  }, [pulse, scale]);
  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <Animated.View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${formatKcalGrouped(eaten)} of ${formatKcalGrouped(target)} calories eaten`}
      style={[
        { width: size, height: size, alignItems: 'center', justifyContent: 'center' },
        pulseStyle,
      ]}
    >
      {rings.map((ring, index) => (
        <RingSegments
          key={ring.color}
          ring={ring}
          size={size}
          radius={size / 2 - SEGMENT_H / 2 - index * (SEGMENT_H + GAP)}
          segments={Math.max(24, 60 - index * 14)}
        />
      ))}
      <Text
        style={{
          fontSize: 20,
          fontWeight: '700',
          color: colors.text,
          fontVariant: ['tabular-nums'],
        }}
      >
        {formatKcalGrouped(Math.round(shown))}
      </Text>
      <Text style={[typography.caption, { color: colors.textMuted }]}>
        of {formatKcalGrouped(target)}
      </Text>
    </Animated.View>
  );
}

function RingSegments({
  ring,
  size,
  radius,
  segments,
}: {
  ring: Ring;
  size: number;
  radius: number;
  segments: number;
}) {
  const { colors } = useTheme();
  // Inner rings count up on their own so all three sweep together.
  const value = useCountUp(ring.eaten);
  const fraction = ring.target > 0 ? value / ring.target : 0;
  const filled = Math.round(Math.min(1, fraction) * segments);
  const fill = fraction > 1 ? colors.progressOver : colors[ring.color];
  return (
    <>
      {Array.from({ length: segments }, (_, i) => {
        const angle = (i / segments) * 2 * Math.PI;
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
              transform: [{ rotate: `${(i / segments) * 360}deg` }],
            }}
          />
        );
      })}
    </>
  );
}
