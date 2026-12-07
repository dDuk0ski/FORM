import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, Easing } from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';
import { enterUp, exitFade } from '@/lib/motion';
import { restClock } from '@/lib/rest';
import { useTheme, withAlpha } from '@/theme';

export interface Rest {
  /** When the rest started and how long it should be, so leaving the screen keeps the time. */
  startedAt: number;
  seconds: number;
}

/**
 * The rest after a set. A bar drains as time runs out; at zero it buzzes, turns to "Go" and
 * counts the time over. ±15 s moves the end, the cross dismisses it.
 */
export function RestTimer({ rest, onChange, nextLabel }: { rest: Rest; onChange: (rest: Rest | null) => void; nextLabel: string }) {
  const { colors, spacing, radii, typography } = useTheme();
  const [now, setNow] = useState(() => Date.now());
  const left = rest.seconds - (now - rest.startedAt) / 1000;
  const over = left <= 0;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  // one buzz when rest is up, not on every tick after
  const buzzed = useRef(false);
  useEffect(() => {
    if (over && !buzzed.current) {
      buzzed.current = true;
      haptics.success();
    }
    if (!over) buzzed.current = false;
  }, [over]);

  // the bar slides smoothly between ticks instead of stepping every quarter second
  const fill = useSharedValue(Math.max(0, left / rest.seconds));
  useEffect(() => {
    fill.set(withTiming(Math.max(0, left / rest.seconds), { duration: 250, easing: Easing.linear }));
  }, [left, rest.seconds, fill]);
  const bar = useAnimatedStyle(() => ({ width: `${fill.get() * 100}%` }));

  const shift = (delta: number) =>
    onChange({ ...rest, seconds: Math.max(15, rest.seconds + delta) });

  const tint = over ? colors.progressGood : colors.stepper;

  return (
    <Animated.View
      entering={enterUp()}
      exiting={exitFade}
      accessibilityLiveRegion="polite"
      style={{
        overflow: 'hidden',
        borderRadius: radii.xlSoft,
        backgroundColor: withAlpha(tint, 0.14),
      }}
    >
      <Animated.View
        style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: withAlpha(tint, 0.22) }, bar]}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {over ? `Go · ${nextLabel}` : 'Rest'}
          </Text>
          <Text
            accessibilityLabel={over ? `Rest is up, ${Math.round(-left)} seconds over` : `${Math.ceil(left)} seconds of rest left`}
            style={[typography.metric, { color: over ? colors.progressGood : colors.text }]}
          >
            {restClock(over ? Math.floor(left) : Math.ceil(left))}
          </Text>
        </View>
        {over ? null : (
          <>
            <Chip label="−15" a11y="15 seconds less rest" onPress={() => shift(-15)} />
            <Chip label="+15" a11y="15 seconds more rest" onPress={() => shift(15)} />
          </>
        )}
        <Chip label="✕" a11y="Dismiss rest timer" onPress={() => onChange(null)} />
      </View>
    </Animated.View>
  );
}

function Chip({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }) => ({
        minWidth: 44,
        alignItems: 'center',
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.xs,
        borderRadius: radii.pill,
        backgroundColor: colors.surface,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={[typography.subhead, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}
