import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';

import { useReadinessScore, useTodayCheckin } from '@/hooks/useReadiness';
import { readinessLevel } from '@/lib/training';
import { useTheme } from '@/theme';

export function ReadinessCard() {
    const { colors, spacing, radii, typography } = useTheme();
    const checkin = useTodayCheckin();
    const checkedIn = Boolean(checkin.data);
    const score = useReadinessScore();

    if (checkin.isPending) return null;

    const open = () => router.push('/readiness-checkin');

    return (
        <Pressable
            onPress={open}
            accessibilityRole="button"
            accessibilityLabel={
                checkedIn && score.data
                    ? `Readiness ${score.data.score}, ${readinessLevel(score.data.score)}. ${score.data.advice}`
                    : 'How are you feeling today? Check in for workout suggestions'
            }
            accessibilityHint={checkedIn ? 'Edit today’s check-in' : undefined}
            style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                padding: spacing.lg,
                borderRadius: radii.xlSoft,
                backgroundColor: colors.surface,
                opacity: pressed ? 0.8 : 1,
            })}
        >
            {checkedIn && score.data ? (
                <View style={{ alignItems: 'center', minWidth: 52 }}>
                    <Text style={[typography.number, { color: colors.text }]}>{score.data.score}</Text>
                    <Text style={[typography.caption, { color: colors.readiness, fontWeight: '700' }]}>
                        {readinessLevel(score.data.score)}
                    </Text>
                </View>
            ) : (
                <SymbolView name="heart.fill" tintColor={colors.readiness} size={26} />
            )}

            <View style={{ flex: 1, gap: 2 }}>
                {!checkedIn ? (
                    <>
                        <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>How are you feeling today?</Text>
                        <Text style={[typography.caption, { color: colors.textSecondary }]}>Check in for workout suggestions</Text>
                    </>
                ) : score.data ? (
                    <>
                        <Text style={[typography.label, { color: colors.readiness }]}>Readiness</Text>
                        <Text style={[typography.body, { color: colors.textSecondary }]}>{score.data.advice}</Text>
                    </>
                ) : (
                    <>
                        <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>Checked in</Text>
                        <Text style={[typography.caption, { color: colors.textSecondary }]}>
                            {score.isPending ? 'Getting your score…' : 'Your score isn’t available right now'}
                        </Text>
                    </>
                )}
            </View>

            <SymbolView name="chevron.right" tintColor={colors.textMuted} size={14} weight="semibold" />
        </Pressable>
    );
}
