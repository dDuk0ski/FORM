import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components';
import { useRecentWorkouts, useWorkout } from '@/hooks/useWorkouts';
import { todayLocal } from '@/lib/dates';
import { displayName, muscleLabel, todayLabel, workoutSummary } from '@/lib/training';
import { useTheme } from '@/theme';
import type { WorkoutDetail } from '@/types/workout';

// TODO(Train): show readiness advice from ml.getReadiness (GET /readiness)
// TODO(Train): first visit goes to fitness onboarding

type SetlistExercise = WorkoutDetail['exercises'][number];

const number = (i: number) => String(i + 1).padStart(2, '0');

function openLogger(workoutId?: string, workoutExerciseId?: string) {
    router.push({ pathname: '/workout-logger', params: { workoutId, workoutExerciseId } });
}

// the next exercise up, highlighted with a start button
function CurrentCard({ exercise, index }: { exercise: SetlistExercise; index: number }) {
    const { colors, spacing, radii, typography } = useTheme();
    const name = displayName(exercise.exercise_name);
    return (
        <View
            style={{
                padding: spacing.lg,
                borderRadius: radii.xlSoft,
                backgroundColor: colors.setlistCurrent,
                gap: spacing.xs,
            }}
        >
            <Text style={[typography.caption, { color: colors.onSetlistCurrent }]}>{number(index)}</Text>
            <Text style={[typography.title, { color: colors.onSetlistCurrent }]}>{name}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
                <Text style={[typography.label, { flex: 1, color: colors.onSetlistCurrent }]}>
                    {muscleLabel(exercise.muscles)}
                </Text>
                <Pressable
                    onPress={() => openLogger(exercise.workout_id, exercise.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Start ${name}`}
                    style={({ pressed }) => ({
                        paddingHorizontal: spacing.lg,
                        paddingVertical: spacing.sm,
                        borderRadius: radii.pill,
                        backgroundColor: colors.stepper,
                        opacity: pressed ? 0.8 : 1,
                    })}
                >
                    <Text style={[typography.label, { color: colors.stepperText }]}>Start</Text>
                </Pressable>
            </View>
        </View>
    );
}

function SetlistRow({ exercise, index, divider }: { exercise: SetlistExercise; index: number; divider: boolean }) {
    const { colors, spacing, typography } = useTheme();
    const name = displayName(exercise.exercise_name);
    const done = exercise.sets.length > 0;
    return (
        <Pressable
            onPress={() => openLogger(exercise.workout_id, exercise.id)}
            accessibilityRole="button"
            accessibilityLabel={done ? `${name}, done` : name}
            style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                paddingVertical: spacing.lg,
                borderTopWidth: divider ? 1 : 0,
                borderTopColor: colors.cardBorder,
                opacity: pressed ? 0.6 : 1,
            })}
        >
            <Text style={[typography.label, { color: colors.textMuted }]}>{number(index)}</Text>
            <Text style={[typography.body, { flex: 1, color: colors.text, fontWeight: '700' }]}>{name}</Text>
            {done ? <SymbolView name="checkmark.circle.fill" tintColor={colors.link} size={20} /> : null}
        </Pressable>
    );
}

export default function TrainScreen() {
    const { colors, spacing, radii, typography } = useTheme();
    const recent = useRecentWorkouts();
    const todayId = recent.data?.find((w) => w.date === todayLocal())?.id;
    const today = useWorkout(todayId);

    const workout = today.data;
    const exercises = workout?.exercises ?? [];
    const currentIndex = exercises.findIndex((e) => e.sets.length === 0);
    const loading = recent.isPending || (todayId !== undefined && today.isPending);
    const error = recent.error ?? today.error;

    return (
        <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.headerTrain }}>
            <View style={{ width: '90%', alignSelf: 'center', marginTop: spacing.md }}>
                <Text style={[typography.label, { fontSize: 15, lineHeight: 20, color: colors.textMuted, fontWeight: '600' }]}>
                    {todayLabel()}
                </Text>
                <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
                    Today
                </Text>

                {/* today card */}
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

            {/* white sheet */}
            <View
                style={{
                    flex: 1,
                    backgroundColor: colors.surface,
                    borderTopLeftRadius: radii.sheet,
                    borderTopRightRadius: radii.sheet,
                }}
            >
                <ScrollView contentContainerStyle={{ paddingTop: spacing.xl, paddingBottom: spacing.xl }}>
                    <Text
                        style={[
                            typography.heading,
                            { width: '90%', alignSelf: 'center', color: colors.text, fontWeight: '700' },
                        ]}
                    >
                        Today’s setlist
                    </Text>

                    {loading ? (
                        <ActivityIndicator accessibilityLabel="Loading workout" style={{ marginTop: spacing.xl }} />
                    ) : error ? (
                        <View style={{ width: '90%', alignSelf: 'center', gap: spacing.md, marginTop: spacing.md }}>
                            <Text style={[typography.body, { color: colors.danger }]}>{error.message}</Text>
                            <Button
                                title="Retry"
                                variant="secondary"
                                onPress={() => {
                                    void recent.refetch();
                                    void today.refetch();
                                }}
                            />
                        </View>
                    ) : (
                        <>
                            {currentIndex >= 0 ? (
                                <View style={{ width: '94%', alignSelf: 'center', marginTop: spacing.md }}>
                                    <CurrentCard exercise={exercises[currentIndex]} index={currentIndex} />
                                </View>
                            ) : null}

                            <View style={{ width: '88%', alignSelf: 'center', marginTop: spacing.sm }}>
                                {exercises.length === 0 ? (
                                    <Text style={[typography.body, { color: colors.textMuted, paddingVertical: spacing.lg }]}>
                                        No exercises yet.
                                    </Text>
                                ) : null}

                                {exercises.map((exercise, i) =>
                                    i === currentIndex ? null : (
                                        <SetlistRow
                                            key={exercise.id}
                                            exercise={exercise}
                                            index={i}
                                            // no line right under the highlighted card or above the first row
                                            divider={i > 0 && i - 1 !== currentIndex}
                                        />
                                    ),
                                )}

                                {/* actions */}
                                <View
                                    style={{
                                        flexDirection: 'row',
                                        gap: spacing.sm,
                                        paddingTop: spacing.lg,
                                        borderTopWidth: exercises.length > 0 ? 1 : 0,
                                        borderTopColor: colors.cardBorder,
                                    }}
                                >
                                    <Pressable
                                        onPress={() => openLogger(workout?.id)}
                                        accessibilityRole="button"
                                        style={({ pressed }) => ({
                                            flex: 3,
                                            justifyContent: 'center',
                                            paddingVertical: 6,
                                            borderRadius: radii.pill,
                                            borderWidth: 1.5,
                                            borderColor: colors.primarySoftBorder,
                                            backgroundColor: colors.primarySoft,
                                            opacity: pressed ? 0.8 : 1,
                                        })}
                                    >
                                        <Text style={[typography.body, { color: colors.text, textAlign: 'center' }]}>
                                            + Add workout
                                        </Text>
                                    </Pressable>
                                    {/* TODO(Train): recommend screen */}
                                    <Pressable
                                        onPress={() => {}}
                                        accessibilityRole="button"
                                        style={({ pressed }) => ({
                                            flex: 2,
                                            justifyContent: 'center',
                                            paddingVertical: 6,
                                            borderRadius: radii.pill,
                                            borderWidth: 1.5,
                                            borderColor: colors.dangerSoftBorder,
                                            backgroundColor: colors.dangerSoft,
                                            opacity: pressed ? 0.8 : 1,
                                        })}
                                    >
                                        <Text style={[typography.body, { color: colors.text, textAlign: 'center' }]}>
                                            Recommend a workout
                                        </Text>
                                    </Pressable>
                                </View>
                            </View>
                        </>
                    )}
                </ScrollView>
            </View>
        </SafeAreaView>
    );
}
