import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';
import { useTheme } from '@/theme';

import type { PillOption } from './OptionPills';

type SegmentedPillProps<T extends string> = {
  options: PillOption<T>[];
  selected: T | null;
  onSelect: (value: T) => void;
  accessibilityLabel: string;
  height?: number;
};

const PAD = 4;
const SPRING = { damping: 20, stiffness: 260, mass: 0.7 };

// One gray pill split evenly; the selected option gets a white bubble that slides over to
// whatever is picked instead of jumping.
export function SegmentedPill<T extends string>({
  options,
  selected,
  onSelect,
  accessibilityLabel,
  height = 50,
}: SegmentedPillProps<T>) {
  const { colors, radii, typography } = useTheme();
  const [width, setWidth] = useState(0);
  const index = options.findIndex((option) => option.value === selected);
  const segment = options.length > 0 ? (width - PAD * 2) / options.length : 0;

  const x = useSharedValue(0);
  const shown = useSharedValue(index >= 0 ? 1 : 0);
  useEffect(() => {
    if (segment <= 0) return;
    if (index >= 0) x.set(withSpring(index * segment, SPRING));
    shown.set(withSpring(index >= 0 ? 1 : 0, SPRING));
  }, [index, segment, x, shown]);
  const bubble = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateX: x.get() }, { scale: 0.9 + shown.get() * 0.1 }],
  }));

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{
        flexDirection: 'row',
        height,
        padding: PAD,
        borderRadius: radii.pill,
        backgroundColor: colors.surfaceMuted,
      }}
    >
      {segment > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              top: PAD,
              left: PAD,
              width: segment,
              height: height - PAD * 2,
              borderRadius: radii.pill,
              backgroundColor: colors.surface,
            },
            bubble,
          ]}
        />
      ) : null}
      {options.map((option) => {
        const isSelected = option.value === selected;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: isSelected }}
            onPress={() => {
              haptics.select();
              onSelect(option.value);
            }}
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radii.pill,
              // Until the pill has been measured, the plain background marks the choice.
              backgroundColor: isSelected && segment <= 0 ? colors.surface : undefined,
            }}
          >
            <Text
              style={[
                typography.label,
                { fontWeight: '600', color: isSelected ? colors.text : colors.textMuted },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
