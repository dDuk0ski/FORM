import { Pressable, Text, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { hexHeight, hexPoints } from '@/lib/hex';
import { useTheme } from '@/theme';

type HexCellProps = {
  size: number;
  /** Fill colour. Leave out for the dashed "+" cell. */
  color?: string;
  label?: string;
  badge?: string;
  accessibilityLabel: string;
  accessibilityHint?: string;
  onPress?: () => void;
  onLongPress?: () => void;
};

export function HexCell({
  size,
  color,
  label,
  badge,
  accessibilityLabel,
  accessibilityHint,
  onPress,
  onLongPress,
}: HexCellProps) {
  const { colors } = useTheme();
  const height = hexHeight(size);
  const isAdd = color === undefined;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => ({
        width: size,
        height,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Svg width={size} height={height} style={{ position: 'absolute' }}>
        {isAdd ? (
          <Polygon
            points={hexPoints(size, height, 2)}
            fill="none"
            stroke={colors.textMuted}
            strokeWidth={1.5}
            strokeDasharray="4 4"
            strokeLinejoin="round"
          />
        ) : (
          <Polygon
            points={hexPoints(size, height, 2)}
            fill={color}
            stroke={color}
            strokeWidth={4}
            strokeLinejoin="round"
          />
        )}
      </Svg>

      {isAdd ? (
        <Text
          maxFontSizeMultiplier={1.2}
          style={{ color: colors.textMuted, fontSize: Math.round(size * 0.34), fontWeight: '300' }}
        >
          +
        </Text>
      ) : (
        <Text
          // One word stays on one line and shrinks, instead of being split mid-word.
          numberOfLines={label?.includes(' ') ? 2 : 1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          maxFontSizeMultiplier={1.2}
          style={{
            color: colors.text,
            fontSize: Math.round(size * 0.17),
            fontWeight: '600',
            textAlign: 'center',
            paddingHorizontal: Math.round(size * 0.1),
          }}
        >
          {label}
        </Text>
      )}

      {badge ? (
        <View
          style={{
            position: 'absolute',
            top: -2,
            left: size * 0.62,
            minWidth: 22,
            height: 22,
            paddingHorizontal: 4,
            borderRadius: 11,
            backgroundColor: colors.text,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ color: colors.surface, fontSize: 9, fontWeight: '700' }}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
