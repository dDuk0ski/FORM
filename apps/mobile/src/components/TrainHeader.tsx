import { SymbolView } from 'expo-symbols';
import { Text, View } from 'react-native';

import { formatDayHeading } from '@/lib/dates';
import { workoutSummary } from '@/lib/training';
import { useTheme } from '@/theme';
import type { WorkoutDetail } from '@/types/workout';

export function TrainHeader({ workout }: { workout: WorkoutDetail | null }) {
    const { colors, spacing, radii, typography } = useTheme();
    return (
        <View style={{ width: '90%', alignSelf: 'center', marginTop: spacing.md }}>
            <Text style={[typography.label, { fontSize: 15, lineHeight: 20, color: colors.textMuted, fontWeight: '600' }]}>
                {formatDayHeading()}
            </Text>
            <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
                Today
            </Text>

            <View
                style={{
                    marginTop: spacing.md,
                    marginBottom: spacing.lg,
                    padding: spacing.lg,
                    borderRadius: radii.xlSoft,
                    backgroundColor: colors.surface,
                    gap: spacing.sm,
                }}
            >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <SymbolView name="sparkle" tintColor={colors.link} size={18} />
                    <Text style={[typography.label, { color: colors.link }]}>Workouts Today</Text>
                </View>
                <Text style={[typography.body, { color: colors.textSecondary }]}>{workoutSummary(workout)}</Text>
                {workout?.name ? (
                    <View
                        style={{
                            alignSelf: 'flex-start',
                            paddingHorizontal: spacing.md,
                            paddingVertical: spacing.xs,
                            borderRadius: radii.pill,
                            backgroundColor: colors.headerTrain,
                        }}
                    >
                        <Text style={[typography.label, { color: colors.onHeaderTrain }]}>{workout.name}</Text>
                    </View>
                ) : null}
            </View>
        </View>
    );
}
