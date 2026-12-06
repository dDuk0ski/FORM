import { Pressable, Text, TextInput, View } from 'react-native';

import { NUMBER_PAD_DONE } from '@/components/NumberPadDone';
import { WEIGHT_STEPS } from '@/lib/weighIn';
import { useTheme } from '@/theme';

type WeightBoxProps = {
  /** What a screen reader says, e.g. "Weight in pounds". */
  accessibilityLabel: string;
  /** "lb" or "kg", shown next to the box. */
  unit: string;
  /** Raw text, so the person can type "72." or clear the box. */
  value: string;
  onChangeText: (text: string) => void;
  /** Grey text shown while the box is empty, e.g. "150.0". */
  placeholder: string;
  /** Validation message; the box turns red and the message is announced. */
  error: string | null;
};

/** The large weight box at the top of the weigh-in sheet. Also a decimal-pad text input. */
export function WeightBox({
  accessibilityLabel,
  unit,
  value,
  onChangeText,
  placeholder,
  error,
}: WeightBoxProps) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        {/* Same width as the unit on the right, so the box stays centered. */}
        <View style={{ width: spacing.xl }} />
        <TextInput
          accessibilityLabel={accessibilityLabel}
          testID="weight-box"
          value={value}
          onChangeText={onChangeText}
          keyboardType="decimal-pad"
          inputAccessoryViewID={NUMBER_PAD_DONE}
          inputMode="decimal"
          selectTextOnFocus
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          style={[
            typography.number,
            {
              minWidth: 160,
              minHeight: 64,
              textAlign: 'center',
              color: colors.text,
              backgroundColor: colors.surface,
              borderWidth: 2,
              borderColor: error ? colors.danger : colors.chipBorder,
              borderRadius: radii.lg,
              paddingHorizontal: spacing.lg,
            },
          ]}
        />
        <Text style={[typography.body, { width: spacing.xl, color: colors.textMuted }]}>
          {unit}
        </Text>
      </View>
      {error ? (
        <Text
          accessibilityRole="alert"
          style={[typography.caption, { color: colors.danger, textAlign: 'center' }]}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

type WeightStepsProps = {
  /** "lb" or "kg", for the spoken labels. */
  unit: string;
  onStep: (step: number) => void;
};

/** The "-1", "-0.1", "+0.1", "+1" buttons under the weight box. */
export function WeightSteps({ unit, onStep }: WeightStepsProps) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.md }}>
      {WEIGHT_STEPS.map((step) => (
        <Pressable
          key={step}
          accessibilityRole="button"
          accessibilityLabel={`${step > 0 ? 'Add' : 'Subtract'} ${Math.abs(step)} ${unit}`}
          testID={`weight-step-${step}`}
          onPress={() => onStep(step)}
          style={({ pressed }) => ({
            minWidth: 56,
            minHeight: 44,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: spacing.md,
            borderRadius: radii.pill,
            borderWidth: 2,
            borderColor: colors.chipBorder,
            backgroundColor: colors.surface,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Text style={[typography.label, { color: colors.text, fontWeight: '600' }]}>
            {`${step > 0 ? '+' : ''}${step}`}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
