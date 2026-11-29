import { SymbolView } from 'expo-symbols';
import { Text, View } from 'react-native';

import { TabbedRow } from '@/components/food';
import { formatDayHeading, todayLocal } from '@/lib/dates';
import { weightInUnits, weightUnitLabel } from '@/lib/units';
import { formatChange } from '@/lib/weighIn';
import type { IsoDate } from '@/types/api';
import type { BodyMetric, Units } from '@/types/bodyMetrics';
import { useTheme } from '@/theme';

import { formatEntryDate } from './WeighInHistory';

function localDate(date: IsoDate): Date {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return new Date(year, month - 1, day);
}

/** Whole local days from `date` to today. */
function daysBefore(date: IsoDate, now: Date): number {
  const today = localDate(todayLocal(now));
  return Math.round((today.getTime() - localDate(date).getTime()) / 86_400_000);
}

/**
 * The line under the title. Weigh-ins store only a date (no time), so no time is shown:
 * "Monday, Nov 9" under "Yesterday", or e.g. "4 days ago" under an older date.
 */
export function previousWeighInSubtitle(date: IsoDate, now: Date = new Date()): string {
  const days = daysBefore(date, now);
  return days <= 1 ? formatDayHeading(localDate(date)) : `${days} days ago`;
}

type PreviousWeighInRowProps = {
  previous: BodyMetric;
  units: Units;
  /** What is in the weight box now, in `units`; null when it is empty or not a number. */
  current: number | null;
};

/**
 * The last weigh-in before today, in the food-row style: scale tab, day, its weight, and the
 * change from it to what is in the box. The change pill is neutral for both signs: whether a
 * drop is good depends on the person's goal.
 */
export function PreviousWeighInRow({ previous, units, current }: PreviousWeighInRowProps) {
  const { colors, spacing, radii, typography } = useTheme();
  const unit = weightUnitLabel(units);
  const title = formatEntryDate(previous.date);
  const subtitle = previousWeighInSubtitle(previous.date);
  const value = weightInUnits(previous.weightKg, units);
  const weight = value.toFixed(1);
  const change = current !== null && current > 0 ? formatChange(current, value) : null;

  return (
    <View
      accessible
      accessibilityLabel={[
        `Previous weigh-in: ${title}`,
        subtitle,
        `${weight} ${unit}`,
        change ? `change ${change} ${unit}` : null,
      ]
        .filter(Boolean)
        .join(', ')}
    >
      <TabbedRow
        testID="previous-weigh-in"
        tabColor={colors.weighInTab}
        tab={<SymbolView name="scalemass.fill" tintColor={colors.onPrimarySoft} size={24} />}
        accessory={
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              minHeight: 44,
              paddingLeft: spacing.md,
              paddingRight: spacing.xs,
              borderRadius: radii.pill,
              borderWidth: 2,
              borderColor: colors.chipBorder,
            }}
          >
            <Text style={[typography.body, { color: colors.text, fontVariant: ['tabular-nums'] }]}>
              {weight}
            </Text>
            {change ? (
              <View
                testID="weight-change-pill"
                style={{
                  minWidth: 52,
                  alignItems: 'center',
                  paddingVertical: spacing.xs,
                  paddingHorizontal: spacing.sm,
                  borderRadius: radii.pill,
                  backgroundColor: colors.weightChange,
                }}
              >
                <Text
                  style={[
                    typography.label,
                    { color: colors.text, fontWeight: '600', fontVariant: ['tabular-nums'] },
                  ]}
                >
                  {change}
                </Text>
              </View>
            ) : null}
          </View>
        }
      >
        <Text style={[typography.body, { color: colors.text, fontWeight: '600' }]}>{title}</Text>
        <Text style={[typography.label, { color: colors.textMuted }]}>{subtitle}</Text>
      </TabbedRow>
    </View>
  );
}
