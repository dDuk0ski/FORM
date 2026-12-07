import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, OptionPills, TileRow, type PillOption } from '@/components';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useExerciseBrowse } from '@/hooks/useExercises';
import { routineDraft, useRoutineDraft } from '@/hooks/useRoutines';
import { useAddToToday, useRemoveExercise, useTodayWorkout } from '@/hooks/useWorkouts';
import { haptics } from '@/lib/haptics';
import { toggleExercise } from '@/lib/routines';
import { displayName, exerciseGroup, groupIcon } from '@/lib/training';
import { useTheme } from '@/theme';
import type { Exercise, ExerciseGroup } from '@/types/exercise';

type Group = 'all' | ExerciseGroup;

const GROUPS: PillOption<Group>[] = [
    { value: 'all', label: 'All' },
    { value: 'push', label: 'Push' },
    { value: 'pull', label: 'Pull' },
    { value: 'legs', label: 'Legs' },
    { value: 'cardio', label: 'Cardio' },
];

type RowProps = { exercise: Exercise; added: boolean; disabled: boolean; onToggle: () => void };

function ExerciseRow({ exercise, added, disabled, onToggle }: RowProps) {
    const { colors, radii, typography } = useTheme();
    const name = displayName(exercise.name);
    return (
        <TileRow
            color={colors.exerciseTile}
            icon={groupIcon(exerciseGroup(exercise))}
            right={
                <Pressable
                    onPress={onToggle}
                    disabled={disabled}
                    accessibilityRole="button"
                    accessibilityLabel={added ? `Remove ${name}` : `Add ${name}`}
                    accessibilityState={{ disabled, selected: added }}
                    hitSlop={8}
                    style={({ pressed }) => ({
                        width: 32,
                        height: 32,
                        borderRadius: radii.pill,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: added ? colors.link : colors.stepper,
                        opacity: pressed || disabled ? 0.6 : 1,
                    })}
                >
                    <SymbolView name={added ? 'checkmark' : 'plus'} tintColor={colors.stepperText} size={16} />
                </Pressable>
            }
        >
            <Text numberOfLines={2} style={[typography.body, { color: colors.text, fontWeight: '600' }]}>
                {name}
            </Text>
        </TileRow>
    );
}

// Two modes: by default a tap adds to today's workout. Opened with `for=routine` from the routine
// builder, a tap adds to (or takes out of) the routine being built instead, and nothing is saved
// until the builder saves.
export default function ChooseExerciseScreen() {
    const { colors, spacing, radii, typography } = useTheme();
    const insets = useSafeAreaInsets();
    const forRoutine = useLocalSearchParams<{ for?: string }>().for === 'routine';
    const draft = useRoutineDraft();
    const [query, setQuery] = useState('');
    const [group, setGroup] = useState<Group>('all');
    const search = useDebouncedValue(query);
    const browse = useExerciseBrowse({ query: search, group: group === 'all' ? null : group });
    const today = useTodayWorkout();
    const add = useAddToToday();
    const remove = useRemoveExercise();

    const items = browse.data?.pages.flatMap((p) => p.items) ?? [];
    const total = browse.data?.pages[0]?.total ?? 0;
    // catalog id -> the row in today's workout, so tapping the check can undo the add
    const added = new Map(today.workout?.exercises.map((e) => [e.exercise_id, e]));

    const inRoutine = new Set(draft.exercises.map((e) => e.exercise_id));
    const isAdded = (id: string) => (forRoutine ? inRoutine.has(id) : added.has(id));

    const toggle = (exercise: Exercise) => {
        if (forRoutine) {
            haptics.select();
            routineDraft.update((d) => ({ ...d, exercises: toggleExercise(d.exercises, exercise) }));
            return;
        }
        const row = added.get(exercise.id);
        if (!row) {
            add.mutate({ workoutId: today.workout?.id, exercise });
        } else if (row.sets.length === 0) {
            remove.mutate(row.id);
        } else {
            // it has sets, so make sure before deleting them
            Alert.alert(`Remove ${displayName(exercise.name)}?`, 'Its logged sets will be deleted too.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Remove', style: 'destructive', onPress: () => remove.mutate(row.id) },
            ]);
        }
    };
    const title = GROUPS.find((g) => g.value === group)?.label;

    return (
        <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.headerTrain }}>
            {/* back + title */}
            <View style={{ width: '90%', alignSelf: 'center', justifyContent: 'center', marginTop: spacing.sm }}>
                <Pressable
                    onPress={() => router.back()}
                    accessibilityRole="button"
                    accessibilityLabel="Back"
                    style={({ pressed }) => ({
                        position: 'absolute',
                        left: 0,
                        width: 40,
                        height: 40,
                        borderRadius: radii.pill,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: colors.surface,
                        opacity: pressed ? 0.8 : 1,
                        zIndex: 1,
                    })}
                >
                    <SymbolView name="chevron.left" tintColor={colors.text} size={18} />
                </Pressable>
                <Text
                    accessibilityRole="header"
                    style={[typography.body, { color: colors.text, fontWeight: '700', textAlign: 'center', lineHeight: 40 }]}
                >
                    {forRoutine ? 'Add to routine' : 'Choose Workout'}
                </Text>
            </View>

            {/* search */}
            <View
                style={{
                    width: '85%',
                    alignSelf: 'center',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    marginTop: spacing.xl,
                    paddingHorizontal: spacing.lg,
                    borderRadius: radii.pill,
                    backgroundColor: colors.surface,
                }}
            >
                <SymbolView name="magnifyingglass" tintColor={colors.textMuted} size={18} />
                <TextInput
                    value={query}
                    onChangeText={setQuery}
                    placeholder="Search for a workout"
                    placeholderTextColor={colors.textMuted}
                    accessibilityLabel="Search exercises"
                    autoCorrect={false}
                    returnKeyType="search"
                    clearButtonMode="while-editing"
                    style={[typography.body, { flex: 1, color: colors.text, paddingVertical: spacing.md }]}
                />
            </View>

            {/* groups, centered but scrolls if they don't fit */}
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ flexGrow: 0, marginTop: spacing.md }}
                contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: '5%' }}
            >
                <OptionPills options={GROUPS} selected={group} onSelect={setGroup} accessibilityLabel="Exercise type" />
            </ScrollView>

            {/* white sheet */}
            <View
                style={{
                    flex: 1,
                    marginTop: spacing.md,
                    backgroundColor: colors.surface,
                    borderTopLeftRadius: radii.sheet,
                    borderTopRightRadius: radii.sheet,
                    paddingTop: spacing.xl,
                }}
            >
                <View
                    style={{
                        width: '90%',
                        alignSelf: 'center',
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        marginBottom: spacing.md,
                    }}
                >
                    <Text style={[typography.label, { color: colors.textMuted }]}>{title}</Text>
                    {browse.data ? (
                        <Text style={[typography.label, { color: colors.textMuted, fontWeight: '600' }]}>
                            {total === 1 ? '1 item' : `${total} items`}
                        </Text>
                    ) : null}
                </View>

                {browse.isPending ? (
                    <ActivityIndicator accessibilityLabel="Loading exercises" style={{ marginTop: spacing.xl }} />
                ) : browse.error ? (
                    <View style={{ width: '90%', alignSelf: 'center', gap: spacing.md }}>
                        <Text style={[typography.body, { color: colors.danger }]}>{browse.error.message}</Text>
                        <Button title="Retry" variant="secondary" onPress={() => browse.refetch()} />
                    </View>
                ) : (
                    <FlatList
                        data={items}
                        keyExtractor={(item) => item.id}
                        renderItem={({ item }) => (
                            <ExerciseRow
                                exercise={item}
                                added={isAdded(item.id)}
                                // one at a time so the first add can't start two workouts
                                disabled={!forRoutine && (add.isPending || remove.isPending || today.isPending)}
                                onToggle={() => toggle(item)}
                            />
                        )}
                        onEndReached={() => {
                            if (browse.hasNextPage && !browse.isFetchingNextPage) void browse.fetchNextPage();
                        }}
                        onEndReachedThreshold={0.5}
                        contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.xl }}
                        keyboardShouldPersistTaps="handled"
                        keyboardDismissMode="on-drag"
                        ListFooterComponent={
                            browse.isFetchingNextPage ? <ActivityIndicator style={{ marginTop: spacing.md }} /> : undefined
                        }
                        ListEmptyComponent={
                            <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center', marginTop: spacing.xl }]}>
                                No exercises match
                            </Text>
                        }
                    />
                )}

                {add.error || remove.error ? (
                    <Text style={[typography.label, { color: colors.danger, textAlign: 'center', padding: spacing.md }]}>
                        {(add.error ?? remove.error)?.message}
                    </Text>
                ) : null}

                {forRoutine ? (
                    <View style={{ width: '90%', alignSelf: 'center', paddingTop: spacing.sm, paddingBottom: Math.max(insets.bottom, spacing.lg) }}>
                        <Button
                            title={
                                draft.exercises.length === 0
                                    ? 'Done'
                                    : `Done · ${draft.exercises.length} ${draft.exercises.length === 1 ? 'exercise' : 'exercises'}`
                            }
                            variant="soft"
                            onPress={() => router.back()}
                        />
                    </View>
                ) : null}
            </View>
        </SafeAreaView>
    );
}
