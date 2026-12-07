import { useEffect, useState } from 'react';
import { Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { formatShortDate } from '@/lib/dates';
import { enterFade, SLOW } from '@/lib/motion';
import { trendGeometry, type ProjectionPoint, type TrendPoint } from '@/lib/weightTrend';
import { useTheme, withAlpha } from '@/theme';

// The weight trend, drawn with plain Views (no SVG library is installed):
//   raw     every weigh-in as a faint dot: the noise the trend smooths out
//   trend   the smoothed line, one rotated bar per pair of points
//   band    where the trend is heading if the pace holds: thin translucent columns that widen,
//           with a dotted centre line, after a hairline at the last weigh-in
// The history reveals left to right, then the band fades in. One accessible image with a
// summary label; the pieces are hidden from VoiceOver.

const LINE = 3;
const RAW_DOT = 5;
const END_DOT = 12;
const INSET = END_DOT / 2;
const BAND_STEP = 3;
const LABEL_HEIGHT = 18;
const LABEL_WIDTH = 64;

type TrendChartProps = {
  /** Weigh-ins in the range with their trend, oldest first. */
  series: readonly TrendPoint[];
  /** The projection from the last weigh-in, or empty for none. */
  band: readonly ProjectionPoint[];
  accessibilityLabel: string;
  height?: number;
};

export function TrendChart({ series, band, accessibilityLabel, height = 168 }: TrendChartProps) {
  const { colors, spacing, typography } = useTheme();
  const [width, setWidth] = useState(0);
  const onLayout = (event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.width);
    if (next !== width) setWidth(next);
  };

  const plotWidth = Math.max(0, width - INSET * 2);
  const plotHeight = Math.max(0, height - INSET * 2);
  const geometry = trendGeometry(series, band, plotWidth, plotHeight);

  const reveal = useSharedValue(0);
  useEffect(() => {
    if (width > 0) reveal.set(withTiming(1, SLOW));
  }, [width, reveal]);
  const mask = useAnimatedStyle(() => ({ width: reveal.get() * width }));

  const segments = [];
  for (let i = 1; i < geometry.trend.length; i += 1) {
    const a = geometry.trend[i - 1]!;
    const b = geometry.trend[i]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    segments.push(
      <View
        key={a.date}
        testID="trend-segment"
        style={{
          position: 'absolute',
          left: INSET + (a.x + b.x) / 2 - length / 2,
          top: INSET + (a.y + b.y) / 2 - LINE / 2,
          width: length,
          height: LINE,
          borderRadius: LINE / 2,
          backgroundColor: colors.chartLine,
          transform: [{ rotate: `${Math.atan2(b.y - a.y, b.x - a.x)}rad` }],
        }}
      />,
    );
  }

  // Columns every BAND_STEP points, each spanning the band at that x.
  const columns = [];
  if (geometry.band.length > 1) {
    const start = geometry.band[0]!.x;
    const end = geometry.band[geometry.band.length - 1]!.x;
    for (let x = start, i = 0; x < end; x += BAND_STEP, i += 1) {
      const at = bandAt(geometry.band, x);
      columns.push(
        <View
          key={`b${i}`}
          testID="trend-band"
          style={{
            position: 'absolute',
            left: INSET + x,
            top: INSET + at.top,
            width: Math.min(BAND_STEP, end - x),
            height: Math.max(1, at.bottom - at.top),
            backgroundColor: withAlpha(colors.chartLine, 0.12),
          }}
        />,
      );
      if (i % 2 === 0) {
        columns.push(
          <View
            key={`m${i}`}
            style={{
              position: 'absolute',
              left: INSET + x,
              top: INSET + at.mid - 1,
              width: 2,
              height: 2,
              borderRadius: 1,
              backgroundColor: withAlpha(colors.chartLine, 0.6),
            }}
          />,
        );
      }
    }
  }

  const last = geometry.trend[geometry.trend.length - 1];
  const firstDate = series[0]?.date;
  const lastDate = series[series.length - 1]?.date;
  const bandEnd = band[band.length - 1]?.date;
  const labels: { text: string; x: number; align: 'left' | 'center' | 'right' }[] = [];
  if (firstDate && last) {
    if (series.length > 1) labels.push({ text: formatShortDate(firstDate), x: 0, align: 'left' });
    if (bandEnd && lastDate) {
      labels.push({ text: formatShortDate(lastDate), x: last.x, align: 'center' });
      labels.push({ text: formatShortDate(bandEnd), x: plotWidth, align: 'right' });
    } else if (lastDate) {
      labels.push({
        text: formatShortDate(lastDate),
        x: last.x,
        align: series.length > 1 ? 'right' : 'center',
      });
    }
  }

  return (
    <View
      testID="trend-chart"
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      onLayout={onLayout}
      style={{ gap: spacing.sm }}
    >
      <View style={{ height }}>
        {columns.length > 0 && last ? (
          <Animated.View
            entering={enterFade(SLOW.duration)}
            style={{ position: 'absolute', left: 0, top: 0, width, height }}
          >
            <View
              style={{
                position: 'absolute',
                left: INSET + last.x,
                top: 0,
                width: 1,
                height,
                backgroundColor: colors.cardBorder,
              }}
            />
            {columns}
          </Animated.View>
        ) : null}
        <Animated.View style={[{ height, overflow: 'hidden' }, mask]}>
          <View style={{ width, height }}>
            {geometry.raw.map((point) => (
              <View
                key={point.date}
                testID="trend-raw-dot"
                style={{
                  position: 'absolute',
                  left: INSET + point.x - RAW_DOT / 2,
                  top: INSET + point.y - RAW_DOT / 2,
                  width: RAW_DOT,
                  height: RAW_DOT,
                  borderRadius: RAW_DOT / 2,
                  backgroundColor: withAlpha(colors.textMuted, 0.45),
                }}
              />
            ))}
            {segments}
            {last ? (
              <View
                testID="trend-end-dot"
                style={{
                  position: 'absolute',
                  left: INSET + last.x - END_DOT / 2,
                  top: INSET + last.y - END_DOT / 2,
                  width: END_DOT,
                  height: END_DOT,
                  borderRadius: END_DOT / 2,
                  borderWidth: 2,
                  borderColor: colors.surface,
                  backgroundColor: colors.chartLine,
                }}
              />
            ) : null}
          </View>
        </Animated.View>
      </View>
      {labels.length > 0 ? (
        <View style={{ height: LABEL_HEIGHT }}>
          {labels.map((label) => (
            <Text
              key={`${label.text}-${label.align}`}
              numberOfLines={1}
              style={[
                typography.caption,
                {
                  position: 'absolute',
                  width: LABEL_WIDTH,
                  textAlign: label.align,
                  color: colors.textMuted,
                  left: Math.min(
                    Math.max(
                      0,
                      INSET +
                        label.x -
                        (label.align === 'left'
                          ? 0
                          : label.align === 'right'
                            ? LABEL_WIDTH
                            : LABEL_WIDTH / 2),
                    ),
                    Math.max(0, width - LABEL_WIDTH),
                  ),
                },
              ]}
            >
              {label.text}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** The band's top, bottom and centre at `x`, between the projected days either side. */
function bandAt(
  band: readonly { x: number; top: number; bottom: number; mid: number }[],
  x: number,
): { top: number; bottom: number; mid: number } {
  for (let i = 1; i < band.length; i += 1) {
    const a = band[i - 1]!;
    const b = band[i]!;
    if (x <= b.x) {
      const t = b.x === a.x ? 1 : (x - a.x) / (b.x - a.x);
      return {
        top: a.top + (b.top - a.top) * t,
        bottom: a.bottom + (b.bottom - a.bottom) * t,
        mid: a.mid + (b.mid - a.mid) * t,
      };
    }
  }
  const end = band[band.length - 1]!;
  return { top: end.top, bottom: end.bottom, mid: end.mid };
}
