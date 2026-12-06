import { Text, TextInput, View } from 'react-native';

import { NUMBER_PAD_DONE } from '@/components/NumberPadDone';
import { useTheme } from '@/theme';

type MeasurementFieldProps = {
  /** Visible label, e.g. "Waist (optional)". */
  label: string;
  /** What a screen reader says, e.g. "Weight in pounds". */
  accessibilityLabel: string;
  /** Short unit shown next to the box, e.g. "lb". */
  unit: string;
  /** Raw text, so the person can type "72." or clear the box. */
  value: string;
  onChangeText: (text: string) => void;
  /** Validation message; the box turns red and the message is announced. */
  error: string | null;
  /** The big centered number at the top of the weigh-in screen. */
  large?: boolean;
};

/** A decimal number box with its unit, for weight and waist. */
export function MeasurementField({
  label,
  accessibilityLabel,
  unit,
  value,
  onChangeText,
  error,
  large = false,
}: MeasurementFieldProps) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <View style={{ gap: spacing.xs, alignItems: large ? 'center' : 'stretch' }}>
      <Text style={[typography.label, { color: colors.textMuted }]}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <TextInput
          accessibilityLabel={accessibilityLabel}
          value={value}
          onChangeText={onChangeText}
          keyboardType="decimal-pad"
          inputAccessoryViewID={NUMBER_PAD_DONE}
          inputMode="decimal"
          selectTextOnFocus
          placeholder="0.0"
          placeholderTextColor={colors.textMuted}
          style={[
            large ? typography.number : typography.heading,
            {
              minWidth: large ? 160 : 0,
              flex: large ? undefined : 1,
              minHeight: large ? 64 : 44,
              textAlign: 'center',
              color: colors.text,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: error ? colors.danger : colors.chipBorder,
              borderRadius: large ? radii.lg : radii.pill,
              paddingHorizontal: spacing.lg,
            },
          ]}
        />
        <Text style={[typography.body, { color: colors.textMuted }]}>{unit}</Text>
      </View>
      {error ? (
        <Text
          accessibilityRole="alert"
          style={[
            typography.caption,
            { color: colors.danger, textAlign: large ? 'center' : 'left' },
          ]}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}
