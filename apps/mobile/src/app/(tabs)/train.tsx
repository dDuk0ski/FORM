import { Redirect, router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components';
import { useTrainingPreferences } from '@/hooks/useTrainingPreferences';
import { useRemoveExercise, useTodayWorkout } from '@/hooks/useWorkouts';
import { displayName, muscleLabel, todayLabel, workoutSummary } from '@/lib/training';
import { useTheme } from '@/theme';
import type { WorkoutDetail } from '@/types/workout';

// TODO(Train): show readiness advice from ml.getReadiness (GET /readiness)

type SetlistExercise = WorkoutDetail['exercises'][number];

const number = (i: number) => String(i + 1).padStart(2, '0');

function openLogger(workoutId?: string, workoutExerciseId?: string) {
    router.push({ pathname: '/log-sets', params: { workoutId, workoutExerciseId } });
}

// long press an exercise to remove it, warns if it has sets since those go too
function useRemovePrompt() {
    const remove = useRemoveExercise();
    return (exercise: SetlistExercise) => {
        const count = exercise.sets.length;
        Alert.alert(
            `Remove ${displayName(exercise.exercise_name)}?`,
            count > 0 ? `Its ${count === 1 ? 'logged set' : `${count} logged sets`} will be deleted too.` : undefined,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: () =>
                        remove.mutate(exercise.id, {
                            onError: (e) => Alert.alert('Couldn’t remove it', e.message),
                        }),
                },
            ],
        );
    };
}

// the next exercise up, highlighted with a start button
type ItemProps = { exercise: SetlistExercise; index: number; onLongPress: () => void };

function CurrentCard({ exercise, index, onLongPress }: ItemProps) {
    const { colors, spacing, radii, typography } = useTheme();
    const name = displayName(exercise.exercise_name);
    return (
        <Pressable
            onLongPress={onLongPress}
            delayLongPress={300}
            accessibilityHint="Long press to remove"
            style={{
                padding: spacing.lg,
                borderRadius: radii.xlSoft,
                backgroundColor: colors.setlistCurrent,
                gap: spacing.xs,
            }}
        >
            <Text style={[typography.label, { color: colors.onSetlistCurrent, fontWeight: '700' }]}>{number(index)}</Text>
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
                        paddingHorizontal: spacing.xxl,
                        paddingVertical: 10,
                        borderRadius: radii.pill,
                        backgroundColor: colors.stepper,
                        opacity: pressed ? 0.8 : 1,
                    })}
                >
                    <Text style={[typography.body, { color: colors.stepperText, fontWeight: '600' }]}>Start</Text>
                </Pressable>
            </View>
        </Pressable>
    );
}

function SetlistRow({ exercise, index, divider, onLongPress }: ItemProps & { divider: boolean }) {
    const { colors, spacing, typography } = useTheme();
    const name = displayName(exercise.exercise_name);
    const done = exercise.sets.length > 0;
    return (
        <Pressable
            onPress={() => openLogger(exercise.workout_id, exercise.id)}
            onLongPress={onLongPress}
            delayLongPress={300}
            accessibilityRole="button"
            accessibilityLabel={done ? `${name}, done` : name}
            accessibilityHint="Long press to remove"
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
            <Text style={[typography.label, { color: colors.textMuted, fontWeight: '700' }]}>{number(index)}</Text>
            <Text style={[typography.heading, { fontSize: 22, lineHeight: 30, flex: 1, color: colors.text, fontWeight: '800' }]}>{name}</Text>
            {done ? <SymbolView name="checkmark.circle.fill" tintColor={colors.link} size={20} /> : null}
        </Pressable>
    );
}

export default function TrainScreen() {
    const { colors, spacing, radii, typography } = useTheme();
    const { workout, isPending: loading, error, refetch } = useTodayWorkout();
    const promptRemove = useRemovePrompt();
    const prefs = useTrainingPreferences();
    const exercises = workout?.exercises ?? [];
    const currentIndex = exercises.findIndex((e) => e.sets.length === 0);

    // first visit: no training preferences yet, so set them up first
    if (prefs.data === null) return <Redirect href="/fitness-setup" />;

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
                            <Button title="Retry" variant="secondary" onPress={refetch} />
                        </View>
                    ) : (
                        <>
                            <View style={{ width: '88%', alignSelf: 'center', marginTop: spacing.md }}>
                                {exercises.length === 0 ? (
                                    <Text style={[typography.body, { color: colors.textMuted, paddingVertical: spacing.lg }]}>
                                        No exercises yet.
                                    </Text>
                                ) : null}

                                {/* the next one up turns into the card in place, the list never reorders */}
                                {exercises.map((exercise, i) =>
                                    i === currentIndex ? (
                                        <View key={exercise.id} style={{ marginHorizontal: '-3.4%', marginVertical: spacing.xs }}>
                                            <CurrentCard exercise={exercise} index={i} onLongPress={() => promptRemove(exercise)} />
                                        </View>
                                    ) : (
                                        <SetlistRow
                                            key={exercise.id}
                                            exercise={exercise}
                                            index={i}
                                            onLongPress={() => promptRemove(exercise)}
                                            // no line touching the card or above the first row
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
                                        borderTopWidth: exercises.length > 0 && currentIndex !== exercises.length - 1 ? 1 : 0,
                                        borderTopColor: colors.cardBorder,
                                    }}
                                >
                                    <Pressable
                                        onPress={() => router.push('/choose-exercise')}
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
