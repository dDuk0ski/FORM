import { useEffect, useMemo } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useCountUp } from '@/hooks/useCountUp';
import { QUICK, SMOOTH } from '@/lib/motion';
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
const SEGMENT_H = 8;
const GAP = 3;

// Concentric rings of short segments, drawn with plain Views (no SVG library is installed):
// calories outside, protein and carbs inside. Each fills to its share of the target and sweeps
// to a new value when food is logged; past the target a ring turns red.
export function CalorieRing({
  eaten,
  target,
  protein,
  carbs,
  pulse = 0,
  size = 156,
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
      // a gentle swell and settle, no wobble
      withSequence(withTiming(1.04, QUICK), withTiming(1, SMOOTH)),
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
          fontSize: 18,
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
  // Count up in whole segments, so each ring re-renders once per segment that lights up
  // instead of every frame; all three still sweep together.
  const fraction = ring.target > 0 ? ring.eaten / ring.target : 0;
  const filled = Math.round(useCountUp(Math.round(Math.min(1, fraction) * segments)));
  const fill = fraction > 1 ? colors.progressOver : colors[ring.color];
  const track = colors.ringTrack;
  return useMemo(
    () => (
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
                backgroundColor: i < filled ? fill : track,
                left: size / 2 + radius * Math.sin(angle) - SEGMENT_W / 2,
                top: size / 2 - radius * Math.cos(angle) - SEGMENT_H / 2,
                transform: [{ rotate: `${(i / segments) * 360}deg` }],
              }}
            />
          );
        })}
      </>
    ),
    [filled, fill, track, segments, size, radius],
  );
}
