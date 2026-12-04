import { Text, View } from 'react-native';

import { EmptyState } from '@/components';
import { softShadow } from '@/components/food';
import { todayLocal } from '@/lib/dates';
import { formatWaist, formatWeight, formatWeightChange } from '@/lib/units';
import type { IsoDate } from '@/types/api';
import type { BodyMetric, Units } from '@/types/bodyMetrics';
import { useTheme } from '@/theme';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function localDate(date: IsoDate): Date {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return new Date(year, month - 1, day);
}

/** "Today", "Yesterday", or e.g. "Mon, Nov 9", on the device's calendar. */
export function formatEntryDate(date: IsoDate, now: Date = new Date()): string {
  if (date === todayLocal(now)) {
    return 'Today';
  }
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (date === todayLocal(yesterday)) {
    return 'Yesterday';
  }
  const d = localDate(date);
  return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

export const HISTORY_ROWS = 7;

type WeighInHistoryProps = {
  /** Newest first. The row after the last one shown is still used for its change. */
  entries: BodyMetric[];
  units: Units;
};

/**
 * The last 7 weigh-ins with the change from the entry before each. The change is plain text
 * in a neutral pill: going up or down is not shown as good or bad.
 */
export function WeighInHistory({ entries, units }: WeighInHistoryProps) {
  const { colors, spacing, radii, typography } = useTheme();
  if (entries.length === 0) {
    return <EmptyState title="No weigh-ins yet." />;
  }
  return (
    <View style={{ gap: spacing.md }}>
      {entries.slice(0, HISTORY_ROWS).map((entry, index) => {
        const previous = entries[index + 1];
        const day = formatEntryDate(entry.date);
        const weight = formatWeight(entry.weightKg, units);
        const change = previous
          ? formatWeightChange(entry.weightKg, previous.weightKg, units)
          : null;
        const waist = entry.waistCm === null ? null : `Waist ${formatWaist(entry.waistCm, units)}`;
        return (
          <View
            key={entry.date}
            accessible
            accessibilityLabel={[day, weight, change ? `change ${change}` : null, waist]
              .filter(Boolean)
              .join(', ')}
            testID={`weigh-in-row-${entry.date}`}
            style={[
              {
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                minHeight: 56,
                paddingVertical: spacing.md,
                paddingHorizontal: spacing.lg,
                borderRadius: radii.lg,
                backgroundColor: colors.surface,
              },
              softShadow(colors),
            ]}
          >
            <View style={{ flex: 1, gap: spacing.xs / 2 }}>
              <Text style={[typography.body, { color: colors.text, fontWeight: '600' }]}>
                {day}
              </Text>
              {waist ? (
                <Text style={[typography.caption, { color: colors.textMuted }]}>{waist}</Text>
              ) : null}
            </View>
            <Text style={[typography.body, { color: colors.text, fontVariant: ['tabular-nums'] }]}>
              {weight}
            </Text>
            {change ? (
              <View
                style={{
                  minWidth: 64,
                  alignItems: 'center',
                  paddingVertical: spacing.xs / 2,
                  paddingHorizontal: spacing.sm,
                  borderRadius: radii.pill,
                  backgroundColor: colors.surfaceMuted,
                }}
              >
                <Text
                  style={[
                    typography.caption,
                    { color: colors.textMuted, fontVariant: ['tabular-nums'] },
                  ]}
                >
                  {change}
                </Text>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
