import { Pressable, Text } from 'react-native';

import { useTheme } from '@/theme';

type BubbleFromPantryProps = {
  name: string;
  size: number;
  /** Fill when not picked. */
  color: string;
  picked: boolean;
  onPress: () => void;
};

export function BubbleFromPantry({ name, size, color, picked, onPress }: BubbleFromPantryProps) {
  const { colors } = useTheme();
  const width = size;
  const height = size;
  const borderRadius = size / 2;
  const backgroundColor = picked ? colors.stepper : color;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: picked }}
      accessibilityLabel={name}
      style={{
        width,
        height,
        borderRadius,
        backgroundColor,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        style={{
          color: picked ? colors.stepperText : colors.text,
          textAlign: 'center',
        }}
        numberOfLines={2}
      >
        {name}
      </Text>
    </Pressable>
  );
}
