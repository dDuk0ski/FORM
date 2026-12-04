import { useState } from 'react';
import { Text, View, type LayoutChangeEvent } from 'react-native';

import { formatShortDate } from '@/lib/dates';
import { chartPoints, xLabels, type ChartPoint } from '@/lib/progress';
import type { BodyMetric } from '@/types/bodyMetrics';
import { useTheme } from '@/theme';

// A small line chart drawn with plain Views (no SVG library is installed):
//   line   one thin View per pair of points, as long as the distance between them and
//          rotated by their angle around its center
//   fill   narrow vertical bars from the line down to the bottom, in a translucent color
//   dots   a small dot per point (up to SMALL_DOT_LIMIT points) and a larger end dot
//   labels up to 5 dates under the chart
// It is one accessible image with a summary label; the pieces are hidden from VoiceOver.

const LINE = 2.5;
const SMALL_DOT = 5;
const END_DOT = 12;
/** Room around the plot so the end dot is never clipped. */
const INSET = END_DOT / 2;
/** Width of each fill bar, in points. */
const FILL_STEP = 3;
/** Above this many points the small dots would overlap, so only the end dot is drawn. */
export const SMALL_DOT_LIMIT = 60;
const LABEL_WIDTH = 56;
const LABEL_HEIGHT = 18;

/** The line's y at `x`, between the two points around it. */
function lineYAt(points: ChartPoint[], x: number): number {
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]!;
    const b = points[i]!;
    if (x <= b.x) {
      return b.x === a.x ? b.y : a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y);
    }
  }
  return points[points.length - 1]!.y;
}

type LineChartProps = {
  /** Weigh-ins oldest first. 0 or 1 point is fine (nothing, or a single dot). */
  points: readonly BodyMetric[];
  /** One sentence for VoiceOver, e.g. "Weight from 82.0 to 79.4 kilograms over the last 30 days". */
  accessibilityLabel: string;
  /** Height of the plot, without the date labels. */
  height?: number;
};

export function LineChart({ points, accessibilityLabel, height = 160 }: LineChartProps) {
  const { colors, spacing, typography } = useTheme();
  const [width, setWidth] = useState(0);

  const onLayout = (event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.width);
    if (next !== width) {
      setWidth(next);
    }
  };

  const plotWidth = Math.max(0, width - INSET * 2);
  const plotHeight = Math.max(0, height - INSET * 2);
  const plotted = chartPoints(points, plotWidth, plotHeight);
  const labels = plotted.length > 0 ? xLabels(points) : [];

  const segments = [];
  for (let i = 1; i < plotted.length; i += 1) {
    const a = plotted[i - 1]!;
    const b = plotted[i]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    segments.push(
      <View
        key={`s${i}`}
        testID="chart-segment"
        style={{
          position: 'absolute',
          left: INSET + (a.x + b.x) / 2 - length / 2,
          top: INSET + (a.y + b.y) / 2 - LINE / 2,
          width: length,
          height: LINE,
          borderRadius: LINE / 2,
          backgroundColor: colors.chartLine,
          transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
        }}
      />,
    );
  }

  const fill = [];
  if (plotted.length > 1) {
    const start = plotted[0]!.x;
    const end = plotted[plotted.length - 1]!.x;
    for (let x = start; x < end; x += FILL_STEP) {
      const barWidth = Math.min(FILL_STEP, end - x);
      const top = INSET + lineYAt(plotted, x + barWidth / 2);
      fill.push(
        <View
          key={`f${x}`}
          testID="chart-fill"
          style={{
            position: 'absolute',
            left: INSET + x,
            top,
            width: barWidth,
            height: Math.max(0, height - top),
            backgroundColor: colors.chartFill,
          }}
        />,
      );
    }
  }

  const showSmallDots = plotted.length > 1 && plotted.length <= SMALL_DOT_LIMIT;
  const last = plotted[plotted.length - 1];

  return (
    <View
      testID="line-chart"
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      onLayout={onLayout}
      style={{ gap: spacing.sm }}
    >
      <View style={{ height }}>
        {fill}
        {segments}
        {showSmallDots
          ? plotted.slice(0, -1).map((point) => (
              <View
                key={point.date}
                testID="chart-dot"
                style={{
                  position: 'absolute',
                  left: INSET + point.x - SMALL_DOT / 2,
                  top: INSET + point.y - SMALL_DOT / 2,
                  width: SMALL_DOT,
                  height: SMALL_DOT,
                  borderRadius: SMALL_DOT / 2,
                  backgroundColor: colors.chartLine,
                }}
              />
            ))
          : null}
        {last ? (
          <View
            testID="chart-end-dot"
            style={{
              position: 'absolute',
              left: INSET + last.x - END_DOT / 2,
              top: INSET + last.y - END_DOT / 2,
              width: END_DOT,
              height: END_DOT,
              borderRadius: END_DOT / 2,
              backgroundColor: colors.chartLine,
            }}
          />
        ) : null}
      </View>
      {labels.length > 0 ? (
        <View style={{ height: LABEL_HEIGHT }}>
          {labels.map((label) => (
            <Text
              key={label.date}
              testID="chart-x-label"
              numberOfLines={1}
              style={[
                typography.caption,
                {
                  position: 'absolute',
                  width: LABEL_WIDTH,
                  left: Math.min(
                    Math.max(0, INSET + label.at * plotWidth - LABEL_WIDTH / 2),
                    Math.max(0, width - LABEL_WIDTH),
                  ),
                  textAlign: label.at === 0 ? 'left' : label.at === 1 ? 'right' : 'center',
                  color: colors.textMuted,
                },
              ]}
            >
              {formatShortDate(label.date)}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}
