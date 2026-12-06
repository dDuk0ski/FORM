import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components';
import { RoundBackButton } from '@/components/food';
import { useTrainingPreferences } from '@/hooks/useTrainingPreferences';
import { useAddManyToToday, useRecommendations, useTodayWorkout } from '@/hooks/useWorkouts';
import { displayName, exerciseGroup, groupIcon, recommendLabel } from '@/lib/training';
import { useTheme, type ColorTokens } from '@/theme';
import type { Exercise } from '@/types/exercise';

// TODO(Train): swap for recommend generator

const GRID_HEIGHT = 360;
const TALL = 3;
const SHORT = 2;

type CardProps = { exercise: Exercise | undefined; color: keyof ColorTokens; flex: number; selected: boolean; onPress: () => void };

function RecommendCard({ exercise, color, flex, selected, onPress }: CardProps) {
    const { colors, spacing, radii, typography } = useTheme();
    if (!exercise) return <View style={{ flex }} />;
    const name = displayName(exercise.name);
    const label = recommendLabel(exercise);
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="checkbox"
            accessibilityLabel={`${name}, ${label}`}
            accessibilityState={{ checked: selected }}
            style={({ pressed }) => ({
                flex,
                justifyContent: 'space-between',
                padding: spacing.lg,
                borderRadius: radii.xlSoft,
                backgroundColor: colors[color],
                opacity: pressed ? 0.85 : 1,
            })}
        >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <SymbolView name={groupIcon(exerciseGroup(exercise))} tintColor={colors.text} size={30} />
                {selected ? (
                    <View
                        style={{
                            width: 28,
                            height: 28,
                            borderRadius: radii.pill,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: colors.progressGood,
                        }}
                    >
                        <SymbolView name="checkmark" tintColor={colors.onSetlistCurrent} size={13} weight="bold" />
                    </View>
                ) : null}
            </View>
            <View>
                <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>{name}</Text>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>{label}</Text>
            </View>
        </Pressable>
    );
}

export default function RecommendWorkoutScreen() {
    const { colors, spacing, radii, typography } = useTheme();
    const insets = useSafeAreaInsets();
    const { workout, isPending: workoutLoading } = useTodayWorkout();
    const prefs = useTrainingPreferences();
    const existingIds = workout?.exercises.map((e) => e.exercise_id) ?? [];
    const recs = useRecommendations(existingIds, prefs.data, !workoutLoading && !prefs.isPending);
    const add = useAddManyToToday();
    const [picked, setPicked] = useState<string[]>([]);

    // lifts on the left, cardio on the right
    const slots = recs.data ? [recs.data.lifts[0], recs.data.lifts[1], recs.data.cardio[0], recs.data.cardio[1]] : [];
    const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

    const card = (i: number, color: keyof ColorTokens, flex: number) => {
        const exercise = slots[i];
        return (
            <RecommendCard
                exercise={exercise}
                color={color}
                flex={flex}
                selected={exercise ? picked.includes(exercise.id) : false}
                onPress={() => exercise && toggle(exercise.id)}
            />
        );
    };

    const addPicked = () => {
        const chosen = slots.filter((e): e is Exercise => e !== undefined && picked.includes(e.id));
        add.mutate({ workoutId: workout?.id, exercises: chosen }, { onSuccess: () => router.back() });
    };

    return (
        <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.headerTrain }}>
            {/* just a way back and the title: the Train header is one screen behind */}
            <View style={{ width: '90%', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', marginTop: spacing.md, marginBottom: spacing.lg }}>
                <RoundBackButton onPress={() => router.back()} />
                <Text accessibilityRole="header" style={[typography.heading, { flex: 1, textAlign: 'center', color: colors.text, fontWeight: '700' }]}>
                    Recommended workouts
                </Text>
                <View style={{ width: 44 }} />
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
                <ScrollView contentContainerStyle={{ width: '90%', alignSelf: 'center', paddingTop: spacing.xl, gap: spacing.md }}>
                    <Text style={[typography.label, { color: colors.textSecondary }]}>Pick the ones to add to today.</Text>

                    {recs.isPending ? (
                        <ActivityIndicator accessibilityLabel="Loading recommendations" style={{ marginTop: spacing.xl }} />
                    ) : recs.error ? (
                        <View style={{ gap: spacing.md }}>
                            <Text style={[typography.body, { color: colors.danger }]}>{recs.error.message}</Text>
                            <Button title="Retry" variant="secondary" onPress={() => void recs.refetch()} />
                        </View>
                    ) : slots.every((e) => !e) ? (
                        <Text style={[typography.body, { color: colors.textMuted }]}>Nothing new to recommend right now.</Text>
                    ) : (
                        <View style={{ height: GRID_HEIGHT, flexDirection: 'row', gap: spacing.sm }}>
                            <View style={{ flex: 1, gap: spacing.sm }}>
                                {card(0, 'recommendLavender', TALL)}
                                {card(1, 'recommendRose', SHORT)}
                            </View>
                            <View style={{ flex: 1, gap: spacing.sm }}>
                                {card(2, 'recommendMint', SHORT)}
                                {card(3, 'recommendMint', TALL)}
                            </View>
                        </View>
                    )}
                </ScrollView>

                <View style={{ width: '90%', alignSelf: 'center', gap: spacing.sm, paddingBottom: Math.max(insets.bottom, spacing.lg) }}>
                    {add.isError ? (
                        <Text accessibilityRole="alert" style={[typography.caption, { color: colors.danger, textAlign: 'center' }]}>
                            {add.error.message}
                        </Text>
                    ) : null}
                    <Button title="Add to today" variant="soft" onPress={addPicked} disabled={picked.length === 0 || add.isPending} />
                </View>
            </View>
        </SafeAreaView>
    );
}
