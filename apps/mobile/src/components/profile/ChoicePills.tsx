import { Pressable, Text, View } from 'react-native';

import { useTheme } from '@/theme';

export type Choice<T extends string> = { value: T; label: string };

type ChoicePillsProps<T extends string> = {
  /** Read out as the group's name, e.g. "Goal". */
  label: string;
  options: readonly Choice<T>[];
  /** Null when nothing is picked yet: no pill is selected. */
  selected: T | null;
  onSelect: (value: T) => void;
  disabled?: boolean;
};

/** A row of selectable pills (one choice), in the food screens' chip style. */
export function ChoicePills<T extends string>({
  label,
  options,
  selected,
  onSelect,
  disabled = false,
}: ChoicePillsProps<T>) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}
    >
      {options.map((option) => {
        const isSelected = option.value === selected;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: isSelected, disabled }}
            disabled={disabled}
            onPress={() => onSelect(option.value)}
            style={({ pressed }) => ({
              minHeight: 44,
              minWidth: 44,
              justifyContent: 'center',
              paddingHorizontal: spacing.lg,
              borderRadius: radii.pill,
              borderWidth: 1,
              borderColor: isSelected ? colors.primarySoftBorder : colors.chipBorder,
              backgroundColor: isSelected ? colors.primarySoft : colors.surface,
              opacity: pressed || disabled ? 0.7 : 1,
            })}
          >
            <Text
              style={[typography.label, { color: isSelected ? colors.onPrimarySoft : colors.text }]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
