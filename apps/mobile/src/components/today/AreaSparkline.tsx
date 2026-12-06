import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useTheme, withAlpha } from '@/theme';

const COLUMN = 3;

type AreaSparklineProps = {
  /** Oldest first. Two or more to draw a trend. */
  values: number[];
  height?: number;
  color?: string;
  /** A faint placeholder shape, for before there is any data. */
  ghost?: boolean;
};

const GHOST = [6, 5.6, 5.8, 5.1, 4.9, 4.4, 4.5, 3.9, 3.6, 3.4];

/**
 * The Figma's Progress "burndown": a line with the area under it shaded, drawn as thin columns
 * (no SVG library in the app) and revealed left to right when it appears.
 */
export function AreaSparkline({ values, height = 44, color, ghost = false }: AreaSparklineProps) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const tint = ghost ? colors.textMuted : (color ?? colors.chartLine);
  const series = ghost || values.length < 2 ? GHOST : values;
  const min = Math.min(...series);
  const max = Math.max(...series);
  const span = max - min || 1;
  const columns = Math.max(0, Math.floor(width / COLUMN));

  // Value at a column, by straight-line interpolation between the points either side.
  const at = (column: number) => {
    const position = (column / Math.max(1, columns - 1)) * (series.length - 1);
    const left = Math.floor(position);
    const right = Math.min(series.length - 1, left + 1);
    const t = position - left;
    return series[left]! * (1 - t) + series[right]! * t;
  };

  const reveal = useSharedValue(0);
  useEffect(() => {
    if (width > 0) reveal.set(withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) }));
  }, [width, reveal]);
  const mask = useAnimatedStyle(() => ({ width: reveal.get() * width }));

  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ height, opacity: ghost ? 0.35 : 1 }}
    >
      <Animated.View style={[{ height, overflow: 'hidden' }, mask]}>
        <View style={{ width, height, flexDirection: 'row', alignItems: 'flex-end' }}>
          {Array.from({ length: columns }, (_, column) => {
            // 15% headroom above the highest point so the line never touches the top.
            const fraction = 0.15 + ((at(column) - min) / span) * 0.7;
            return (
              <View
                key={column}
                style={{
                  width: COLUMN,
                  height: fraction * height,
                  borderTopWidth: 2,
                  borderTopColor: tint,
                  backgroundColor: withAlpha(tint, 0.14),
                }}
              />
            );
          })}
        </View>
      </Animated.View>
    </View>
  );
}
