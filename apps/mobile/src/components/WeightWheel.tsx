import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { runOnJS, useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';
import { useTheme } from '@/theme';

const TICK = 14;
const MAJOR_EVERY = 5;

type WeightWheelProps = {
  /** Current value, in `unit`. */
  value: number;
  onChange: (value: number) => void;
  /** One tick. 5 lb by default; every fifth tick is a labelled major one. */
  step?: number;
  max?: number;
  unit?: string;
  accessibilityLabel?: string;
};

/**
 * A ruler you drag sideways to set a weight: it snaps to each step with a light tick under the
 * thumb, and a firmer one on every labelled mark. Typing in the field above still works; the
 * wheel follows it.
 */
export function WeightWheel({
  value,
  onChange,
  step = 5,
  max = 1000,
  unit = 'lb',
  accessibilityLabel = 'Weight',
}: WeightWheelProps) {
  const { colors, spacing, typography } = useTheme();
  const [width, setWidth] = useState(0);
  const scroll = useRef<Animated.ScrollView>(null);
  const count = Math.floor(max / step) + 1;
  const index = Math.min(count - 1, Math.max(0, Math.round(value / step)));

  // The last index this wheel reported, so a value it set itself does not scroll it again.
  const reported = useRef(index);
  const seen = useSharedValue(index);

  const report = useCallback(
    (next: number) => {
      if (next === reported.current) return;
      reported.current = next;
      if (next % MAJOR_EVERY === 0) haptics.bump();
      else haptics.select();
      onChange(next * step);
    },
    [onChange, step],
  );

  const onScroll = useAnimatedScrollHandler((event) => {
    const next = Math.min(count - 1, Math.max(0, Math.round(event.contentOffset.x / TICK)));
    if (next !== seen.get()) {
      seen.set(next);
      runOnJS(report)(next);
    }
  });

  // Follow changes made elsewhere (typing, the +/- buttons, a suggestion).
  useEffect(() => {
    if (index === reported.current) return;
    reported.current = index;
    seen.set(index);
    scroll.current?.scrollTo({ x: index * TICK, animated: true });
  }, [index, seen]);

  const adjust = (delta: number) => {
    const next = Math.min(count - 1, Math.max(0, index + delta));
    scroll.current?.scrollTo({ x: next * TICK, animated: true });
  };

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ text: `${value} ${unit}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => adjust(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ height: 64, justifyContent: 'center' }}
    >
      {width > 0 ? (
        <Animated.ScrollView
          ref={scroll}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={TICK}
          decelerationRate="fast"
          scrollEventThrottle={16}
          onScroll={onScroll}
          contentOffset={{ x: index * TICK, y: 0 }}
          contentContainerStyle={{ paddingHorizontal: width / 2 - TICK / 2, alignItems: 'flex-start' }}
        >
          {Array.from({ length: count }, (_, i) => {
            const major = i % MAJOR_EVERY === 0;
            return (
              <View key={i} style={{ width: TICK, alignItems: 'center' }}>
                <View
                  style={{
                    width: major ? 2 : 1,
                    height: major ? 26 : 14,
                    marginTop: major ? 0 : 6,
                    borderRadius: 1,
                    backgroundColor: major ? colors.text : colors.textMuted,
                  }}
                />
                {major ? (
                  <Text
                    numberOfLines={1}
                    style={[
                      typography.caption,
                      { position: 'absolute', top: 30, width: 48, textAlign: 'center', color: colors.textMuted },
                    ]}
                  >
                    {i * step}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </Animated.ScrollView>
      ) : null}
      {/* the pointer: fixed in the middle while the ruler slides under it */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: width / 2 - 2,
          top: spacing.xs - 4,
          width: 4,
          height: 34,
          borderRadius: 2,
          backgroundColor: colors.link,
        }}
      />
    </View>
  );
}
