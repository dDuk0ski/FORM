import { Text, View } from 'react-native';

import { useTheme } from '@/theme';

type StatTileProps = {
  label: string;
  value: string | number;
  unit?: string;
  caption?: string;
  /** Keep the value on one line, shrinking it to fit instead of wrapping. */
  singleLine?: boolean;
  /** 'over': marks a value past its target (border in the over-target color). */
  tone?: 'default' | 'over';
};

export function StatTile({
  label,
  value,
  unit,
  caption,
  singleLine = false,
  tone = 'default',
}: StatTileProps) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        minWidth: 140,
        padding: spacing.lg,
        gap: spacing.xs,
        borderRadius: radii.lg,
        backgroundColor: colors.surface,
        borderColor: tone === 'over' ? colors.progressOver : colors.border,
        borderWidth: 1,
      }}
    >
      <Text style={[typography.label, { color: colors.textMuted }]}>{label}</Text>
      <Text
        style={[typography.number, { color: colors.text }]}
        numberOfLines={singleLine ? 1 : undefined}
        adjustsFontSizeToFit={singleLine}
        minimumFontScale={singleLine ? 0.5 : undefined}
      >
        {value}
        {unit ? <Text style={[typography.body, { color: colors.textMuted }]}> {unit}</Text> : null}
      </Text>
      {caption ? (
        <Text style={[typography.caption, { color: colors.textMuted }]}>{caption}</Text>
      ) : null}
    </View>
  );
}
