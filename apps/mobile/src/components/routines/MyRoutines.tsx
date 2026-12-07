import { router } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Button } from '@/components/Button';
import { PressableScale } from '@/components/motion';
import { useArchiveRoutine, useDuplicateRoutine, useRoutines, useStartRoutine } from '@/hooks/useRoutines';
import { useTodayWorkout } from '@/hooks/useWorkouts';
import { haptics } from '@/lib/haptics';
import { enterFade, layoutMotion } from '@/lib/motion';
import { ROUTINE_TEMPLATES, weekdayOf, weekdaysLabel } from '@/lib/routines';
import { useTheme } from '@/theme';
import type { Routine } from '@/types/routine';

const openBuilder = (params: { id?: string; template?: string } = {}) => router.push({ pathname: '/routine-builder', params });

function RoutineCard({ routine, today, starting, onStart, onMore }: {
    routine: Routine;
    today: boolean;
    starting: boolean;
    onStart: () => void;
    onMore: () => void;
}) {
    const { colors, spacing, radii, typography } = useTheme();
    const count = routine.exercises.length;
    const days = weekdaysLabel(routine.weekdays) || 'Any day';
    const detail = `${days} · ${count === 1 ? '1 exercise' : `${count} exercises`}`;
    return (
        <Pressable
            onPress={() => openBuilder({ id: routine.id })}
            onLongPress={onMore}
            delayLongPress={300}
            accessibilityRole="button"
            accessibilityLabel={`${routine.name}, ${detail}${today ? ', planned for today' : ''}`}
            accessibilityHint="Opens the routine to edit. Long press to duplicate or archive"
            style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                padding: spacing.lg,
                borderRadius: radii.xlSoft,
                borderWidth: 1,
                borderColor: today ? colors.primarySoftBorder : colors.cardBorder,
                backgroundColor: today ? colors.primarySoft : colors.surface,
                opacity: pressed ? 0.8 : 1,
            })}
        >
            <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Text numberOfLines={1} style={[typography.lead, { flexShrink: 1, color: colors.text, fontWeight: '600' }]}>
                        {routine.name}
                    </Text>
                    {today ? (
                        <View style={{ paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radii.pill, backgroundColor: colors.stepper }}>
                            <Text style={[typography.caption, { color: colors.stepperText, fontWeight: '600' }]}>Today</Text>
                        </View>
                    ) : null}
                </View>
                <Text style={[typography.label, { color: colors.textMuted }]}>{detail}</Text>
            </View>
            <PressableScale
                haptic
                scale={0.94}
                onPress={onStart}
                disabled={count === 0 || starting}
                accessibilityRole="button"
                accessibilityLabel={`Start ${routine.name}`}
                accessibilityState={{ disabled: count === 0 || starting, busy: starting }}
                style={{
                    minWidth: 84,
                    alignItems: 'center',
                    paddingHorizontal: spacing.xl,
                    paddingVertical: 10,
                    borderRadius: radii.pill,
                    backgroundColor: colors.stepper,
                    opacity: count === 0 ? 0.4 : 1,
                }}
            >
                {starting ? (
                    <ActivityIndicator color={colors.stepperText} />
                ) : (
                    <Text style={[typography.body, { color: colors.stepperText, fontWeight: '600' }]}>Start</Text>
                )}
            </PressableScale>
        </Pressable>
    );
}

// The Train tab's routines: start one in a tap, tap to edit, long press for duplicate or archive.
// With none yet, the starter templates are one tap from a ready-made day.
export function MyRoutines() {
    const { colors, spacing, radii, typography } = useTheme();
    const list = useRoutines();
    const { workout } = useTodayWorkout();
    const start = useStartRoutine();
    const duplicate = useDuplicateRoutine();
    const archive = useArchiveRoutine();
    const weekday = weekdayOf();

    const run = (routine: Routine) =>
        start.mutate(routine.id, {
            onSuccess: ({ workoutId, workoutExerciseId }) => {
                haptics.success();
                router.push({ pathname: '/log-sets', params: { workoutId, workoutExerciseId } });
            },
            onError: (e) => {
                haptics.error();
                Alert.alert('Couldn’t start it', e.message);
            },
        });

    // a workout already under way today gets the routine added to it, so say so first
    const onStart = (routine: Routine) => {
        const open = workout && workout.duration_minutes === null && workout.exercises.length > 0;
        if (!open) return run(routine);
        Alert.alert(`Add ${routine.name} to today’s workout?`, `Its exercises go after the ${workout.exercises.length} already there.`, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Add', onPress: () => run(routine) },
        ]);
    };

    const onMore = (routine: Routine) => {
        haptics.tap();
        Alert.alert(routine.name, undefined, [
            { text: 'Edit', onPress: () => openBuilder({ id: routine.id }) },
            {
                text: 'Duplicate',
                onPress: () => duplicate.mutate(routine, { onError: (e) => Alert.alert('Couldn’t duplicate it', e.message) }),
            },
            {
                text: 'Archive',
                style: 'destructive',
                onPress: () => archive.mutate(routine.id, { onError: (e) => Alert.alert('Couldn’t archive it', e.message) }),
            },
            { text: 'Cancel', style: 'cancel' },
        ]);
    };

    const routines = list.data ?? [];

    return (
        <View style={{ width: '88%', alignSelf: 'center', marginTop: spacing.xxl, gap: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text accessibilityRole="header" style={[typography.sectionTitle, { color: colors.text }]}>
                    My routines
                </Text>
                <Pressable
                    onPress={() => openBuilder()}
                    accessibilityRole="button"
                    accessibilityLabel="New routine"
                    hitSlop={spacing.sm}
                    style={({ pressed }) => ({
                        paddingHorizontal: spacing.lg,
                        paddingVertical: spacing.xs,
                        borderRadius: radii.pill,
                        borderWidth: 1.5,
                        borderColor: colors.primarySoftBorder,
                        backgroundColor: colors.primarySoft,
                        opacity: pressed ? 0.8 : 1,
                    })}
                >
                    <Text style={[typography.label, { color: colors.text, fontWeight: '600' }]}>+ New</Text>
                </Pressable>
            </View>

            {list.isPending ? (
                <ActivityIndicator accessibilityLabel="Loading routines" />
            ) : list.error ? (
                <View style={{ gap: spacing.md }}>
                    <Text style={[typography.body, { color: colors.danger }]}>{list.error.message}</Text>
                    <Button title="Retry" variant="secondary" onPress={() => void list.refetch()} />
                </View>
            ) : routines.length === 0 ? (
                <View style={{ gap: spacing.md }}>
                    <Text style={[typography.body, { color: colors.textSecondary }]}>
                        Build your own workout days and start them in one tap. Pick a starter to tweak:
                    </Text>
                    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                        {ROUTINE_TEMPLATES.map((t) => (
                            <PressableScale
                                key={t.name}
                                haptic
                                onPress={() => openBuilder({ template: t.name })}
                                accessibilityRole="button"
                                accessibilityLabel={`New routine from ${t.name}: ${t.blurb}`}
                                style={{
                                    flex: 1,
                                    padding: spacing.md,
                                    gap: spacing.xs,
                                    borderRadius: radii.lg,
                                    borderWidth: 1.5,
                                    borderColor: colors.primarySoftBorder,
                                    backgroundColor: colors.primarySoft,
                                }}
                            >
                                <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>{t.name}</Text>
                                <Text numberOfLines={2} style={[typography.caption, { color: colors.textSecondary }]}>
                                    {t.blurb}
                                </Text>
                            </PressableScale>
                        ))}
                    </View>
                </View>
            ) : (
                routines.map((routine) => (
                    <Animated.View key={routine.id} entering={enterFade()} layout={layoutMotion}>
                        <RoutineCard
                            routine={routine}
                            today={routine.weekdays.includes(weekday)}
                            starting={start.isPending && start.variables === routine.id}
                            onStart={() => onStart(routine)}
                            onMore={() => onMore(routine)}
                        />
                    </Animated.View>
                ))
            )}
        </View>
    );
}
