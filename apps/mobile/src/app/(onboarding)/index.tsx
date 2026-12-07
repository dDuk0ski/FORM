import { SymbolView, type SFSymbol } from 'expo-symbols';
import { Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { Button } from '@/components';
import { radii, spacing, typography, useTheme, type ColorTokens } from '@/theme';
import { DURATION, EASE_OUT, enterUp } from '@/lib/motion';

// The four things FORM ties together, in their tab colors: eat, stock, cook, train.
const TILES: { icon: SFSymbol; tone: keyof ColorTokens; label: string }[] = [
    { icon: 'fork.knife', tone: 'headerHome', label: 'Eat' },
    { icon: 'basket', tone: 'headerPantry', label: 'Stock' },
    { icon: 'frying.pan', tone: 'headerRecipes', label: 'Cook' },
    { icon: 'dumbbell', tone: 'headerTrain', label: 'Train' },
];
const TILE = 92;

// Welcome: first screen of onboarding. The mark is a 2x2 of the app's four areas that pops in
// one tile at a time.
export default function WelcomeScreen() {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();

    return (
        <View style={{ flex: 1, backgroundColor: colors.background }}>
        <SafeAreaView edges={['top']} style={{ flex: 1 }}>
            <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.xs }}>
            <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
                Welcome
            </Text>
            <Text style={[typography.lead, { color: colors.textMuted }]}>
                Login or sign up to FORM
            </Text>
            </View>

            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xl }}>
            <View
                accessible
                accessibilityLabel="Eat, stock, cook, train"
                style={{ width: TILE * 2 + spacing.md, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}
            >
                {TILES.map((tile, index) => (
                    <Animated.View
                        key={tile.label}
                        entering={ZoomIn.duration(DURATION.slow).easing(EASE_OUT).delay(120 + index * 80)}
                        style={{
                            width: TILE,
                            height: TILE,
                            borderRadius: radii.xlSoft,
                            backgroundColor: colors[tile.tone],
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 4,
                        }}
                    >
                        <SymbolView name={tile.icon} size={30} tintColor={colors.text} />
                        <Text style={[typography.caption, { color: colors.text, fontWeight: '700' }]}>{tile.label}</Text>
                    </Animated.View>
                ))}
            </View>
            <Animated.Text
                entering={enterUp(480)}
                style={[typography.body, { color: colors.textSecondary, textAlign: 'center', width: '80%' }]}
            >
                Eat for how you train, from what you already have.
            </Animated.Text>
            </View>
        </SafeAreaView>

        {/* bottom tab */}
        <View
            style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: radii.xl,
            borderTopRightRadius: radii.xl,
            paddingTop: spacing.xl,
            paddingBottom: insets.bottom + spacing.lg,
            shadowColor: colors.shadow,
            shadowOffset: { width: 0, height: -4 },
            shadowOpacity: 0.08,
            shadowRadius: 12,
            elevation: 8,
            }}
        >
            <View style={{ width: '90%', alignSelf: 'center', gap: spacing.md }}>
            <Button title="Create Account" variant="soft" onPress={() => router.push('/signup')} />
            <Button title="Login" variant="softOutline" onPress={() => router.push('/login')} />
            </View>
        </View>
        </View>
    );
}