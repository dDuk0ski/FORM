import { View } from 'react-native';

import { formatWeekdayDate } from '@/lib/dates';
import type { ActivityDay } from '@/lib/progress';
import { useTheme } from '@/theme';

const PER_ROW = 7;

/** The last 4 weeks as rows of 7 squares, oldest first; filled = active that day. */
export function StreakGrid({ days }: { days: readonly ActivityDay[] }) {
  const { colors, spacing, radii } = useTheme();
  const rows: ActivityDay[][] = [];
  for (let i = 0; i < days.length; i += PER_ROW) {
    rows.push(days.slice(i, i + PER_ROW));
  }
  return (
    <View style={{ gap: spacing.sm }}>
      {rows.map((row) => (
        <View key={row[0]!.date} style={{ flexDirection: 'row', gap: spacing.sm }}>
          {row.map((day) => (
            <View
              key={day.date}
              testID={day.active ? 'streak-day-active' : 'streak-day-inactive'}
              accessible
              accessibilityLabel={`${day.active ? 'Active' : 'Not active'}, ${formatWeekdayDate(day.date)}`}
              style={{
                flex: 1,
                aspectRatio: 1,
                borderRadius: radii.sm,
                borderWidth: 2,
                backgroundColor: day.active ? colors.streakActive : colors.streakInactive,
                borderColor: day.active ? colors.streakActiveBorder : colors.streakInactiveBorder,
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}
