import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { cellSummary, type CalendarCell } from '@/lib/consistency';
import { formatWeekdayDate } from '@/lib/dates';
import { enterFade } from '@/lib/motion';
import { useTheme, withAlpha } from '@/theme';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const PIP = 4;
/** Fill strength by how many of the three things happened that day. */
const SHADE = [0, 0.35, 0.65, 1];

/**
 * Six Monday-to-Sunday weeks. A day is shaded by how many of food, training and weigh-in
 * happened, and shows a pip for each in a fixed place (left food, middle training, right
 * weigh-in), so position says which as well as color. Today has an outline; days after today
 * are left blank. Each day reads out what happened.
 */
export function ConsistencyCalendar({ weeks }: { weeks: readonly CalendarCell[][] }) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <View
        style={{ flexDirection: 'row', gap: spacing.xs }}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        {WEEKDAYS.map((letter, index) => (
          <Text
            key={index}
            style={[typography.caption, { flex: 1, textAlign: 'center', color: colors.textMuted }]}
          >
            {letter}
          </Text>
        ))}
      </View>
      {weeks.map((week, row) => (
        <Animated.View
          key={week[0]!.date}
          entering={enterFade(row * 40)}
          style={{ flexDirection: 'row', gap: spacing.xs }}
        >
          {week.map((cell) => (
            <View
              key={cell.date}
              testID={cell.future ? 'calendar-future' : `calendar-day-${cell.count}`}
              accessible={!cell.future}
              accessibilityLabel={
                cell.future
                  ? undefined
                  : `${cellSummary(cell)}, ${formatWeekdayDate(cell.date)}${cell.isToday ? ', today' : ''}`
              }
              style={{
                flex: 1,
                aspectRatio: 1,
                borderRadius: radii.sm,
                borderWidth: cell.isToday ? 2 : 1,
                borderColor: cell.isToday
                  ? colors.text
                  : cell.future
                    ? colors.cardBorder
                    : cell.count > 0
                      ? colors.streakActiveBorder
                      : colors.streakInactiveBorder,
                backgroundColor: cell.future
                  ? 'transparent'
                  : cell.count > 0
                    ? withAlpha(colors.streakActive, SHADE[cell.count]!)
                    : colors.streakInactive,
                justifyContent: 'flex-end',
                padding: 3,
              }}
            >
              {cell.count > 0 ? (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Pip on={cell.food} />
                  <Pip on={cell.training} />
                  <Pip on={cell.weighIn} />
                </View>
              ) : null}
            </View>
          ))}
        </Animated.View>
      ))}
    </View>
  );
}

function Pip({ on }: { on: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: PIP,
        height: PIP,
        borderRadius: PIP / 2,
        backgroundColor: on ? colors.text : 'transparent',
      }}
    />
  );
}

/** The key under the calendar: the three pip places in order, each with its count. */
export function CalendarLegend({
  counts,
  days,
}: {
  counts: { food: number; training: number; weighIn: number };
  days: number;
}) {
  const { colors, spacing, typography } = useTheme();
  const items = [
    { label: 'Food', count: counts.food },
    { label: 'Training', count: counts.training },
    { label: 'Weigh-in', count: counts.weighIn },
  ];
  return (
    <View
      style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: spacing.xs }}
    >
      {items.map((item, index) => (
        <View
          key={item.label}
          accessible
          accessibilityLabel={`${item.label}: ${item.count} of the last ${days} days`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}
        >
          <View style={{ flexDirection: 'row', gap: 2 }}>
            {[0, 1, 2].map((slot) => (
              <View
                key={slot}
                style={{
                  width: PIP,
                  height: PIP,
                  borderRadius: PIP / 2,
                  backgroundColor: slot === index ? colors.text : colors.streakInactiveBorder,
                }}
              />
            ))}
          </View>
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            <Text style={{ color: colors.text }}>{item.label}</Text> {item.count}/{days}
          </Text>
        </View>
      ))}
    </View>
  );
}
