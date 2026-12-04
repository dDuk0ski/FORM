import { SymbolView, type SFSymbol } from 'expo-symbols';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/theme';

type TileRowProps = {
    // left tile background
    color: string;
    icon: SFSymbol;
    // right side of the white card, like a + or check button
    right?: ReactNode;
    children: ReactNode;
};

// full width row: colored tile with an icon on the left, white card sliding over it from the
// right and running off the screen edge
export function TileRow({ color, icon, right, children }: TileRowProps) {
    const { colors, spacing, radii } = useTheme();
    return (
        <View style={{ height: 72, backgroundColor: color }}>
            <View style={{ width: '22%', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
                <SymbolView name={icon} tintColor={colors.onSetlistCurrent} size={30} />
            </View>
            <View
                style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    right: 0,
                    left: '22%',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    paddingLeft: spacing.xl,
                    paddingRight: spacing.lg,
                    borderTopLeftRadius: radii.pill,
                    borderBottomLeftRadius: radii.pill,
                    borderWidth: 1,
                    borderRightWidth: 0,
                    borderColor: colors.cardBorder,
                    backgroundColor: colors.surface,
                    shadowColor: colors.shadow,
                    shadowOpacity: 0.12,
                    shadowRadius: 8,
                    shadowOffset: { width: -2, height: 2 },
                }}
            >
                <View style={{ flex: 1 }}>{children}</View>
                {right}
            </View>
        </View>
    );
}
