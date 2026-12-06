import { Text, View } from 'react-native';

import { ProgressBar } from '@/components/ProgressBar';
import { formatDayHeading } from '@/lib/dates';
import { useTheme } from '@/theme';
import type { WorkoutDetail } from '@/types/workout';

// The Train tab's header: the date, "Train", and one line for the day's plan (split chip and how
// far along it is). The setlist below already names every exercise, so this does not repeat it;
// the readiness card under it is the headline.
export function TrainHeader({ workout }: { workout: WorkoutDetail | null }) {
    const { colors, spacing, radii, typography } = useTheme();
    const count = workout?.exercises.length ?? 0;
    const done = workout?.exercises.filter((e) => e.sets.length > 0).length ?? 0;
    const finished = workout?.duration_minutes != null;
    const status =
        count === 0
            ? 'Nothing planned yet'
            : finished
              ? `Finished in ${workout?.duration_minutes} min`
              : done === count
                ? 'All done, nice work'
                : `${done} of ${count} done`;

    return (
        <View style={{ width: '90%', alignSelf: 'center', marginTop: spacing.md, marginBottom: spacing.md, gap: spacing.sm }}>
            <View>
                <Text style={[typography.label, { fontSize: 15, lineHeight: 20, color: colors.textMuted, fontWeight: '600' }]}>
                    {formatDayHeading()}
                </Text>
                <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
                    Train
                </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                {workout?.name ? (
                    <View
                        style={{
                            paddingHorizontal: spacing.md,
                            paddingVertical: spacing.xs,
                            borderRadius: radii.pill,
                            backgroundColor: colors.surface,
                        }}
                    >
                        <Text style={[typography.label, { color: colors.onHeaderTrain, fontWeight: '700' }]}>{workout.name}</Text>
                    </View>
                ) : null}
                <Text style={[typography.label, { color: colors.textSecondary, fontWeight: '600' }]}>{status}</Text>
            </View>
            {count > 0 ? (
                <ProgressBar fraction={done / count} accessibilityLabel={`${done} of ${count} exercises done`} tone="calories" />
            ) : null}
        </View>
    );
}
