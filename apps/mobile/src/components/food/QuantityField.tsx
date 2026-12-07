import { Pressable, Text, TextInput, View } from 'react-native';

import { NUMBER_PAD_DONE } from '@/components/NumberPadDone';
import { useTheme } from '@/theme';

type QuantityFieldProps = {
  label: string;
  /** Raw text, so the person can type "1." or clear the box. Validate with parseQuantity. */
  value: string;
  onChangeText: (text: string) => void;
  onStep: (direction: -1 | 1) => void;
  /** Validation message; the field turns red and the message is announced. */
  error: string | null;
  decrementDisabled?: boolean;
  incrementDisabled?: boolean;
};

/** A number box with minus / plus buttons, for how many servings were eaten. */
export function QuantityField({
  label,
  value,
  onChangeText,
  onStep,
  error,
  decrementDisabled = false,
  incrementDisabled = false,
}: QuantityFieldProps) {
  const { colors, spacing, radii, typography } = useTheme();

  // Figma steppers: minus is an outlined circle, plus is a filled navy circle.
  const stepButton = (direction: -1 | 1, disabled: boolean) => {
    const plus = direction > 0;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${direction < 0 ? 'Decrease' : 'Increase'} ${label}`}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => onStep(direction)}
        style={{
          width: 44,
          height: 44,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: radii.pill,
          borderWidth: 1,
          borderColor: plus ? colors.stepper : colors.chipBorder,
          backgroundColor: plus ? colors.stepper : colors.surface,
          opacity: disabled ? 0.4 : 1,
        }}
      >
        <Text style={[typography.heading, { color: plus ? colors.stepperText : colors.text }]}>
          {direction < 0 ? '−' : '+'}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={[typography.label, { color: colors.textMuted }]}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        {stepButton(-1, decrementDisabled)}
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          keyboardType="decimal-pad"
          inputAccessoryViewID={NUMBER_PAD_DONE}
          selectTextOnFocus
          style={[
            typography.heading,
            {
              flex: 1,
              minHeight: 44,
              textAlign: 'center',
              color: colors.text,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: error ? colors.danger : colors.chipBorder,
              borderRadius: radii.pill,
              paddingHorizontal: spacing.md,
            },
          ]}
        />
        {stepButton(1, incrementDisabled)}
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={[typography.caption, { color: colors.danger }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
