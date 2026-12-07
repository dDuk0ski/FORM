import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { SlideInDown, SlideOutDown } from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';
import { DURATION, EASE_OUT } from '@/lib/motion';
import { formatClock } from '@/lib/setTable';
import { useTheme } from '@/theme';

export interface Rest {
  endsAt: number;
  total: number;
}

/** Counts down from when a set was checked. ±15 s and Skip, then a buzz when time is up. */
export function RestTimer({
  rest,
  onChange,
}: {
  rest: Rest;
  onChange: (next: Rest | null) => void;
}) {
  const { colors, spacing, radii, typography } = useTheme();
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, (rest.endsAt - now) / 1000);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (left > 0) return;
    haptics.success();
    onChange(null);
  }, [left, onChange]);

  const shift = (seconds: number) =>
    onChange({ endsAt: rest.endsAt + seconds * 1000, total: Math.max(1, rest.total + seconds) });

  const fraction = Math.min(1, left / rest.total);

  return (
    <Animated.View
      entering={SlideInDown.duration(DURATION.base).easing(EASE_OUT)}
      exiting={SlideOutDown.duration(DURATION.quick)}
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        left: spacing.lg,
        right: spacing.lg,
        bottom: spacing.xl,
        overflow: 'hidden',
        borderRadius: radii.pill,
        backgroundColor: colors.stepper,
        shadowColor: colors.shadow,
        shadowOpacity: 0.18,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 6 },
      }}
    >
      {/* the bar drains as the rest runs out */}
      <View
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: 0,
          width: `${fraction * 100}%`,
          backgroundColor: colors.progressGood,
          opacity: 0.35,
        }}
      />
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.sm,
          gap: spacing.md,
        }}
      >
        <Pressable
          onPress={() => shift(-15)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="15 seconds less rest"
        >
          <Text style={[typography.subhead, { color: colors.stepperText }]}>−15</Text>
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={[typography.caption, { color: colors.stepperText, opacity: 0.7 }]}>
            Rest
          </Text>
          <Text
            accessibilityLabel={`${Math.ceil(left)} seconds of rest left`}
            style={[typography.metric, { color: colors.stepperText }]}
          >
            {formatClock(Math.ceil(left))}
          </Text>
        </View>
        <Pressable
          onPress={() => shift(15)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="15 seconds more rest"
        >
          <Text style={[typography.subhead, { color: colors.stepperText }]}>+15</Text>
        </Pressable>
        <Pressable
          onPress={() => onChange(null)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Skip rest"
        >
          <Text style={[typography.subhead, { color: colors.stepperText, fontWeight: '700' }]}>
            Skip
          </Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}
