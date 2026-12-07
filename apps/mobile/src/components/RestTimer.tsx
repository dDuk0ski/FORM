import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated';

import type { Rest } from '@/hooks/useRestTimer';
import { enterUp, exitFade } from '@/lib/motion';
import { restClock } from '@/lib/rest';
import { useTheme, withAlpha } from '@/theme';

export type { Rest };

/**
 * The rest after a set. A bar drains as time runs out; at zero it turns to "Go" and counts the
 * time over (the buzz comes from the root, so it plays on any screen). ±15 s moves the end, the cross dismisses it.
 */
export function RestTimer({
  rest,
  onChange,
  nextLabel,
}: {
  rest: Rest;
  onChange: (rest: Rest | null) => void;
  nextLabel: string;
}) {
  const { colors, spacing, radii, typography } = useTheme();
  const [now, setNow] = useState(() => Date.now());
  const left = rest.seconds - (now - rest.startedAt) / 1000;
  const over = left <= 0;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  // the bar slides smoothly between ticks instead of stepping every quarter second
  const fill = useSharedValue(Math.max(0, left / rest.seconds));
  useEffect(() => {
    fill.set(
      withTiming(Math.max(0, left / rest.seconds), { duration: 250, easing: Easing.linear }),
    );
  }, [left, rest.seconds, fill]);
  const bar = useAnimatedStyle(() => ({ width: `${fill.get() * 100}%` }));

  const shift = (delta: number) =>
    onChange({ ...rest, seconds: Math.max(15, rest.seconds + delta) });

  // A plain card on any screen colour, in both themes: surface while resting, the soft green of
  // the app's buttons once rest is up. Time left drains along a thin track at the bottom.
  const cardFill = over ? colors.primarySoft : colors.surface;
  const ink = over ? colors.onPrimarySoft : colors.text;

  return (
    <Animated.View
      entering={enterUp()}
      exiting={exitFade}
      accessibilityLiveRegion="polite"
      style={{
        overflow: 'hidden',
        borderRadius: radii.xlSoft,
        borderWidth: 1,
        borderColor: over ? colors.primarySoftBorder : colors.cardBorder,
        backgroundColor: cardFill,
      }}
    >
      {over ? null : (
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: 4,
            backgroundColor: withAlpha(colors.text, 0.08),
          }}
        >
          <Animated.View style={[{ height: 4, backgroundColor: colors.progressGood }, bar]} />
        </View>
      )}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.sm,
        }}
      >
        <View style={{ flex: 1 }}>
          <Text style={[typography.caption, { color: over ? ink : colors.textSecondary }]}>
            {over ? `Rest’s up · go for ${nextLabel}` : 'Rest'}
          </Text>
          <Text
            accessibilityLabel={
              over
                ? `Rest is up, ${Math.round(-left)} seconds over`
                : `${Math.ceil(left)} seconds of rest left`
            }
            style={[typography.metric, { color: ink }]}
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
        <Chip label="✕" a11y="Dismiss rest timer" onPress={() => onChange(null)} onFill={over} />
      </View>
    </Animated.View>
  );
}

function Chip({
  label,
  a11y,
  onPress,
  onFill = false,
}: {
  label: string;
  a11y: string;
  onPress: () => void;
  onFill?: boolean;
}) {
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
        // on the white card a muted chip; on the green "rest's up" card a white one
        backgroundColor: onFill ? colors.surface : colors.surfaceMuted,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={[typography.subhead, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}
