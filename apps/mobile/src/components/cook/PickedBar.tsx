import { Text, View } from 'react-native';

import { Button } from '@/components';
import { softShadow } from '@/components/food';
import { useTheme } from '@/theme';

type PickedBarProps = {
  pickedColors: string[];
  onConfirm: () => void;
};

const DOT = 22;

export function PickedBar({ pickedColors, onConfirm }: PickedBarProps) {
  const { colors, spacing, radii, typography } = useTheme();
  const count = pickedColors.length;

  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          backgroundColor: colors.text,
          borderRadius: radii.pill,
          paddingLeft: spacing.md,
          paddingRight: spacing.xs,
          paddingVertical: spacing.xs,
        },
        softShadow(colors),
      ]}
    >
      {count > 0 ? (
        <View style={{ flexDirection: 'row' }}>
          {pickedColors.slice(0, 4).map((color, index) => (
            <View
              key={index}
              style={{
                width: DOT,
                height: DOT,
                borderRadius: DOT / 2,
                marginLeft: index === 0 ? 0 : -DOT / 3,
                borderWidth: 2,
                borderColor: colors.text,
                backgroundColor: color,
              }}
            />
          ))}
        </View>
      ) : null}

      <Text style={[typography.label, { flex: 1, color: colors.surface }]}>
        {count === 0 ? 'Nothing picked' : `${count} picked`}
      </Text>

      <Button title="Add To Hive" variant="soft" onPress={onConfirm} />
    </View>
  );
}
