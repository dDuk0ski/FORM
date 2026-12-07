import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components';
import { RoundBackButton } from '@/components/food';
import { PressableScale } from '@/components/motion';
import {
    routineDraft,
    useArchiveRoutine,
    useDuplicateRoutine,
    useRoutine,
    snapshotDraft,
    useRoutineDraftState,
    useSaveRoutine,
    useTemplateCatalog,
} from '@/hooks/useRoutines';
import { haptics } from '@/lib/haptics';
import { enterFade, exitFade, layoutMotion } from '@/lib/motion';
import {
    LIMITS,
    ROUTINE_TEMPLATES,
    WEEKDAY_LETTER,
    WEEKDAY_SHORT,
    draftError,
    draftFromTemplate,
    emptyDraft,
    isTimedExercise,
    moveExercise,
    removeAt,
    restLabel,
    targetLabel,
    toggleWeekday,
    weekdaysLabel,
    withRepsMax,
    withRepsMin,
    withRest,
    withSets,
    type RoutineTemplate,
} from '@/lib/routines';
import { displayName, exerciseGroup, groupIcon } from '@/lib/training';
import { useTheme } from '@/theme';
import type { RoutineDraft, RoutineExercise } from '@/types/routine';

// small round icon button; hitSlop brings it to a 44 pt target
function IconButton({ icon, label, onPress, disabled = false }: { icon: SFSymbol; label: string; onPress: () => void; disabled?: boolean }) {
    const { colors, radii } = useTheme();
    return (
        <Pressable
            onPress={() => {
                haptics.select();
                onPress();
            }}
            disabled={disabled}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled }}
            style={({ pressed }) => ({
                width: 32,
                height: 32,
                borderRadius: radii.pill,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.surfaceMuted,
                opacity: disabled ? 0.35 : pressed ? 0.6 : 1,
            })}
        >
            <SymbolView name={icon} tintColor={colors.text} size={14} weight="semibold" />
        </Pressable>
    );
}

type StepperProps = { label: string; value: string; onMinus: () => void; onPlus: () => void; minusOff: boolean; plusOff: boolean };

// − value +, with the label above. one per target, so each is a single thumb tap
function TargetStepper({ label, value, onMinus, onPlus, minusOff, plusOff }: StepperProps) {
    const { colors, spacing, typography } = useTheme();
    return (
        <View style={{ flex: 1, gap: spacing.xs }}>
            <Text style={[typography.caption, { color: colors.textMuted }]}>{label}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <IconButton icon="minus" label={`Less ${label.toLowerCase()}`} onPress={onMinus} disabled={minusOff} />
                <Text
                    accessibilityLabel={`${label} ${value}`}
                    accessibilityLiveRegion="polite"
                    style={[typography.lead, { color: colors.text, fontVariant: ['tabular-nums'], textAlign: 'center', flex: 1 }]}
                >
                    {value}
                </Text>
                <IconButton icon="plus" label={`More ${label.toLowerCase()}`} onPress={onPlus} disabled={plusOff} />
            </View>
        </View>
    );
}

type CardProps = {
    exercise: RoutineExercise;
    index: number;
    count: number;
    onChange: (next: RoutineExercise) => void;
    onMove: (step: -1 | 1) => void;
    onRemove: () => void;
};

function ExerciseCard({ exercise, index, count, onChange, onMove, onRemove }: CardProps) {
    const { colors, spacing, radii, typography } = useTheme();
    const name = displayName(exercise.exercise_name);
    const timed = isTimedExercise(exercise);
    const { sets, reps, rest } = LIMITS;
    return (
        <View
            style={{
                padding: spacing.lg,
                gap: spacing.md,
                borderRadius: radii.xlSoft,
                borderWidth: 1,
                borderColor: colors.cardBorder,
                backgroundColor: colors.surface,
            }}
        >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <View
                    style={{
                        width: 36,
                        height: 36,
                        borderRadius: radii.pill,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: colors.exerciseTile,
                    }}
                >
                    <SymbolView name={groupIcon(exerciseGroup(exercise))} tintColor={colors.onSetlistCurrent} size={18} />
                </View>
                <View style={{ flex: 1 }}>
                    <Text numberOfLines={2} style={[typography.body, { color: colors.text, fontWeight: '600' }]}>
                        {name}
                    </Text>
                    <Text style={[typography.caption, { color: colors.textMuted }]}>
                        {timed ? 'Marked done in the logger' : `${targetLabel(exercise)} · ${restLabel(exercise.rest_seconds)} rest`}
                    </Text>
                </View>
                <IconButton icon="chevron.up" label={`Move ${name} up`} onPress={() => onMove(-1)} disabled={index === 0} />
                <IconButton icon="chevron.down" label={`Move ${name} down`} onPress={() => onMove(1)} disabled={index === count - 1} />
                <IconButton icon="xmark" label={`Remove ${name}`} onPress={onRemove} />
            </View>

            {timed ? null : (
                <>
                    <View style={{ flexDirection: 'row', gap: spacing.lg }}>
                        <TargetStepper
                            label="Sets"
                            value={String(exercise.target_sets)}
                            onMinus={() => onChange(withSets(exercise, exercise.target_sets - 1))}
                            onPlus={() => onChange(withSets(exercise, exercise.target_sets + 1))}
                            minusOff={exercise.target_sets <= sets.min}
                            plusOff={exercise.target_sets >= sets.max}
                        />
                        <TargetStepper
                            label="Rest"
                            value={restLabel(exercise.rest_seconds)}
                            onMinus={() => onChange(withRest(exercise, exercise.rest_seconds - rest.step))}
                            onPlus={() => onChange(withRest(exercise, exercise.rest_seconds + rest.step))}
                            minusOff={exercise.rest_seconds <= rest.min}
                            plusOff={exercise.rest_seconds >= rest.max}
                        />
                    </View>
                    <View style={{ flexDirection: 'row', gap: spacing.lg }}>
                        <TargetStepper
                            label="Reps from"
                            value={String(exercise.reps_min)}
                            onMinus={() => onChange(withRepsMin(exercise, exercise.reps_min - 1))}
                            onPlus={() => onChange(withRepsMin(exercise, exercise.reps_min + 1))}
                            minusOff={exercise.reps_min <= reps.min}
                            plusOff={exercise.reps_min >= reps.max}
                        />
                        <TargetStepper
                            label="Reps to"
                            value={String(exercise.reps_max)}
                            onMinus={() => onChange(withRepsMax(exercise, exercise.reps_max - 1))}
                            onPlus={() => onChange(withRepsMax(exercise, exercise.reps_max + 1))}
                            minusOff={exercise.reps_max <= reps.min}
                            plusOff={exercise.reps_max >= reps.max}
                        />
                    </View>
                </>
            )}
        </View>
    );
}

function TemplateChip({ template, onPress, disabled }: { template: RoutineTemplate; onPress: () => void; disabled: boolean }) {
    const { colors, spacing, radii, typography } = useTheme();
    return (
        <PressableScale
            haptic
            onPress={onPress}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={`Start from ${template.name}: ${template.blurb}`}
            style={{
                flex: 1,
                padding: spacing.md,
                gap: spacing.xs,
                borderRadius: radii.lg,
                borderWidth: 1.5,
                borderColor: colors.primarySoftBorder,
                backgroundColor: colors.primarySoft,
                opacity: disabled ? 0.5 : 1,
            }}
        >
            <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>{template.name}</Text>
            <Text numberOfLines={2} style={[typography.caption, { color: colors.textSecondary }]}>
                {template.blurb}
            </Text>
        </PressableScale>
    );
}

// Build or edit a routine. Opened with `id` to edit, `template` to start from a starter day, or
// neither for a blank one. Nothing is written until Save.
export default function RoutineBuilderScreen() {
    const { colors, spacing, radii, typography } = useTheme();
    const insets = useSafeAreaInsets();
    const { id, template } = useLocalSearchParams<{ id?: string; template?: string }>();
    const existing = useRoutine(id);
    const starter = ROUTINE_TEMPLATES.find((t) => t.name === template);
    const catalog = useTemplateCatalog(!id);
    const save = useSaveRoutine();
    const duplicate = useDuplicateRoutine();
    const archive = useArchiveRoutine();
    // this visit's claim on the shared draft; the picker it opens edits the same draft
    const [owner] = useState(routineDraft.newOwner);
    const store = useRoutineDraftState();
    const draft = store.draft;
    // the draft as loaded; leaving with anything different asks first
    const baseline = store.owner === owner ? store.baseline : null;
    const [leaving, setLeaving] = useState(false);
    const [showError, setShowError] = useState(false);

    // load once: the saved routine, the template, or a blank draft
    useEffect(() => {
        if (baseline !== null) return;
        let start: RoutineDraft | null = null;
        if (id) {
            if (existing.data) {
                const { id: routineId, name, weekdays, exercises } = existing.data;
                start = { id: routineId, name, weekdays, exercises };
            }
        } else if (starter) {
            if (catalog.data) start = draftFromTemplate(starter, catalog.data);
        } else {
            start = emptyDraft();
        }
        if (start) routineDraft.load(owner, start);
    }, [baseline, owner, id, existing.data, starter, catalog.data]);

    const dirty = baseline !== null && snapshotDraft(draft) !== baseline;
    usePreventRemove(dirty && !leaving, ({ repeat }) => {
        Alert.alert(draft.id ? 'Discard your changes?' : 'Discard this routine?', undefined, [
            { text: 'Keep editing', style: 'cancel' },
            { text: 'Discard', style: 'destructive', onPress: repeat },
        ]);
    });
    // close once the prevent-remove guard is off
    useEffect(() => {
        if (leaving) router.back();
    }, [leaving]);

    const update = (fn: (d: RoutineDraft) => RoutineDraft) => routineDraft.update(fn);
    const setExercises = (fn: (list: RoutineExercise[]) => RoutineExercise[]) => update((d) => ({ ...d, exercises: fn(d.exercises) }));

    const error = draftError(draft);
    const busy = save.isPending || duplicate.isPending || archive.isPending;

    const onSave = () => {
        if (error) {
            setShowError(true);
            haptics.error();
            return;
        }
        save.mutate(draft, {
            onSuccess: () => {
                haptics.success();
                setLeaving(true);
            },
            onError: () => haptics.error(),
        });
    };

    const onMore = () => {
        const saved = existing.data;
        if (!saved) return;
        Alert.alert(saved.name, undefined, [
            {
                text: 'Duplicate',
                onPress: () =>
                    duplicate.mutate(saved, {
                        onSuccess: () => {
                            haptics.success();
                            Alert.alert('Duplicated', `“${saved.name} copy” is in your routines.`);
                        },
                        onError: (e) => Alert.alert('Couldn’t duplicate it', e.message),
                    }),
            },
            {
                text: 'Archive',
                style: 'destructive',
                onPress: () =>
                    archive.mutate(saved.id, {
                        onSuccess: () => setLeaving(true),
                        onError: (e) => Alert.alert('Couldn’t archive it', e.message),
                    }),
            },
            { text: 'Cancel', style: 'cancel' },
        ]);
    };

    const loadError = id ? existing.error : starter ? catalog.error : null;
    const notFound = Boolean(id) && existing.data === null;
    const scheduled = weekdaysLabel(draft.weekdays);
    const showTemplates = draft.id === null && draft.exercises.length === 0;

    return (
        <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.headerTrain }}>
            <View
                style={{
                    width: '90%',
                    alignSelf: 'center',
                    flexDirection: 'row',
                    alignItems: 'center',
                    marginTop: spacing.md,
                    marginBottom: spacing.lg,
                }}
            >
                <RoundBackButton onPress={() => router.back()} />
                <Text accessibilityRole="header" style={[typography.navTitle, { flex: 1, textAlign: 'center', color: colors.text }]}>
                    {id ? 'Edit routine' : 'New routine'}
                </Text>
                {id && existing.data ? (
                    <Pressable
                        onPress={onMore}
                        disabled={busy}
                        accessibilityRole="button"
                        accessibilityLabel="More: duplicate or archive"
                        hitSlop={spacing.xs}
                        style={({ pressed }) => ({
                            width: 44,
                            height: 44,
                            borderRadius: radii.pill,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: colors.surface,
                            opacity: pressed ? 0.8 : 1,
                        })}
                    >
                        <SymbolView name="ellipsis" tintColor={colors.text} size={18} />
                    </Pressable>
                ) : (
                    <View style={{ width: 44 }} />
                )}
            </View>

            <View style={{ flex: 1, backgroundColor: colors.surface, borderTopLeftRadius: radii.sheet, borderTopRightRadius: radii.sheet }}>
                {loadError || notFound ? (
                    <View style={{ width: '90%', alignSelf: 'center', gap: spacing.md, paddingTop: spacing.xl }}>
                        <Text style={[typography.body, { color: colors.danger }]}>
                            {loadError?.message ?? 'This routine isn’t available any more.'}
                        </Text>
                        <Button title="Go back" variant="secondary" onPress={() => router.back()} />
                    </View>
                ) : baseline === null ? (
                    <ActivityIndicator accessibilityLabel="Loading routine" style={{ marginTop: spacing.xl }} />
                ) : (
                    <>
                        <ScrollView
                            keyboardShouldPersistTaps="handled"
                            keyboardDismissMode="on-drag"
                            contentContainerStyle={{ width: '90%', alignSelf: 'center', paddingTop: spacing.xl, paddingBottom: spacing.xl, gap: spacing.lg }}
                        >
                            <TextInput
                                value={draft.name}
                                onChangeText={(name) => update((d) => ({ ...d, name }))}
                                placeholder="Name it, like Push day"
                                placeholderTextColor={colors.textMuted}
                                accessibilityLabel="Routine name"
                                maxLength={LIMITS.name}
                                autoFocus={!id && !starter}
                                returnKeyType="done"
                                style={[
                                    typography.title2,
                                    { color: colors.text, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.cardBorder },
                                ]}
                            />

                            {/* schedule */}
                            <View style={{ gap: spacing.sm }}>
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                                    <Text style={[typography.subhead, { color: colors.text }]}>Days</Text>
                                    <Text style={[typography.caption, { color: colors.textMuted }]}>
                                        {scheduled || 'Optional, start it any day'}
                                    </Text>
                                </View>
                                <View accessibilityRole="none" style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                                    {WEEKDAY_LETTER.map((letter, day) => {
                                        const on = draft.weekdays.includes(day);
                                        return (
                                            <Pressable
                                                key={day}
                                                onPress={() => {
                                                    haptics.select();
                                                    update((d) => ({ ...d, weekdays: toggleWeekday(d.weekdays, day) }));
                                                }}
                                                accessibilityRole="checkbox"
                                                accessibilityLabel={WEEKDAY_SHORT[day]}
                                                accessibilityState={{ checked: on }}
                                                style={({ pressed }) => ({
                                                    width: 40,
                                                    height: 40,
                                                    borderRadius: radii.pill,
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    borderWidth: 1.5,
                                                    borderColor: on ? colors.stepper : colors.chipBorder,
                                                    backgroundColor: on ? colors.stepper : colors.surface,
                                                    opacity: pressed ? 0.7 : 1,
                                                })}
                                            >
                                                <Text style={[typography.label, { color: on ? colors.stepperText : colors.text, fontWeight: '600' }]}>
                                                    {letter}
                                                </Text>
                                            </Pressable>
                                        );
                                    })}
                                </View>
                            </View>

                            {showTemplates ? (
                                <View style={{ gap: spacing.sm }}>
                                    <Text style={[typography.subhead, { color: colors.text }]}>Start from a template</Text>
                                    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                                        {ROUTINE_TEMPLATES.map((t) => (
                                            <TemplateChip
                                                key={t.name}
                                                template={t}
                                                disabled={!catalog.data}
                                                onPress={() => {
                                                    if (!catalog.data) return;
                                                    const filled = draftFromTemplate(t, catalog.data);
                                                    update((d) => ({ ...filled, name: d.name.trim() ? d.name : filled.name, weekdays: d.weekdays }));
                                                }}
                                            />
                                        ))}
                                    </View>
                                    {catalog.error ? (
                                        <Text style={[typography.caption, { color: colors.danger }]}>{catalog.error.message}</Text>
                                    ) : null}
                                </View>
                            ) : null}

                            {/* exercises */}
                            <View style={{ gap: spacing.sm }}>
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                                    <Text style={[typography.sectionTitle, { color: colors.text }]}>Exercises</Text>
                                    {draft.exercises.length > 0 ? (
                                        <Text style={[typography.label, { color: colors.textMuted }]}>{draft.exercises.length}</Text>
                                    ) : null}
                                </View>
                                {draft.exercises.map((exercise, i) => (
                                    <Animated.View key={exercise.exercise_id} entering={enterFade()} exiting={exitFade} layout={layoutMotion}>
                                        <ExerciseCard
                                            exercise={exercise}
                                            index={i}
                                            count={draft.exercises.length}
                                            onChange={(next) => setExercises((list) => list.map((e, j) => (j === i ? next : e)))}
                                            onMove={(step) => setExercises((list) => moveExercise(list, i, step))}
                                            onRemove={() => setExercises((list) => removeAt(list, i))}
                                        />
                                    </Animated.View>
                                ))}
                                <Animated.View layout={layoutMotion}>
                                    <Pressable
                                        onPress={() => router.push({ pathname: '/choose-exercise', params: { for: 'routine' } })}
                                        accessibilityRole="button"
                                        style={({ pressed }) => ({
                                            paddingVertical: spacing.md,
                                            borderRadius: radii.pill,
                                            borderWidth: 1.5,
                                            borderStyle: 'dashed',
                                            borderColor: colors.chipBorder,
                                            opacity: pressed ? 0.6 : 1,
                                        })}
                                    >
                                        <Text style={[typography.body, { color: colors.text, textAlign: 'center', fontWeight: '600' }]}>
                                            + Add exercises
                                        </Text>
                                    </Pressable>
                                </Animated.View>
                            </View>
                        </ScrollView>

                        <View style={{ width: '90%', alignSelf: 'center', gap: spacing.sm, paddingTop: spacing.sm, paddingBottom: Math.max(insets.bottom, spacing.lg) }}>
                            {(showError && error) || save.error ? (
                                <Text accessibilityRole="alert" style={[typography.caption, { color: colors.danger, textAlign: 'center' }]}>
                                    {showError && error ? error : save.error?.message}
                                </Text>
                            ) : null}
                            <Button variant="soft" title={save.isPending ? 'Saving…' : 'Save routine'} onPress={onSave} disabled={busy} />
                        </View>
                    </>
                )}
            </View>
        </SafeAreaView>
    );
}
