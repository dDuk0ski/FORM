import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, SegmentedPill, type PillOption, NUMBER_PAD_DONE } from '@/components';
import { RestTimer } from '@/components/RestTimer';
import { WeightWheel } from '@/components/WeightWheel';
import { haptics } from '@/lib/haptics';
import { plateauNudge, progressStepLb, toPlateLb } from '@/lib/progression';
import { isRecord, recordSetIds } from '@/lib/records';
import { restSeconds } from '@/lib/rest';
import { useNextSet } from '@/hooks/useNextSet';
import { setRest, useRest } from '@/hooks/useRestTimer';
import { useFinishWorkout, useLogSet, useRemoveSet, useSetHistory, useWorkout } from '@/hooks/useWorkouts';
import {
    displayName,
    formatLb,
    inputMode,
    isWorkoutDone,
    kgToLb,
    lbToKg,
    muscleLabel,
    workoutMinutes,
    type InputMode,
} from '@/lib/training';
import { typography as type, useTheme, withAlpha } from '@/theme';
import type { WorkoutDetail } from '@/types/workout';
import { enterUp, exitFade, layoutMotion } from '@/lib/motion';

type LoggedExercise = WorkoutDetail['exercises'][number];

const DEFAULT_SETS = 3;
const DEFAULT_LB = 45;
const DEFAULT_REPS = 8;
// current set: the numbers you edit, and the ×, lb and reps around them
const SET_NUMBER = type.displayXL;
const SET_LABEL = { ...type.title2, lineHeight: 38 } as const;

// reps in reserve (rir), asked as how many more they could have done. optional
// how hard the whole session felt, asked on finish. optional
const RPE_OPTIONS: PillOption<string>[] = Array.from({ length: 11 }, (_, n) => ({ value: String(n), label: String(n) }));

const RIR_OPTIONS: PillOption<string>[] = ['0', '1', '2', '3', '4', '5'].map((n) => ({ value: n, label: n === '5' ? '5+' : n }));

type Form = { weight: string; reps: string; rir: string | null };
type NumberField = 'weight' | 'reps';

function validateSet({ weight, reps }: Form, mode: InputMode): string | null {
    const lb = Number(weight);
    const r = Number(reps);
    if (mode === 'bodyweight') {
        // added weight is optional, blank counts as none
        if (!Number.isFinite(lb) || lb < 0 || lb > 1000) return 'Enter added weight up to 1000 lb';
    } else if (weight.trim() === '' || !Number.isFinite(lb) || lb < 5 || lb > 1000) return 'Enter a weight from 5 to 1000 lb';
    if (!Number.isInteger(r) || r < 1 || r > 100) return 'Enter 1 to 100 reps';
    return null;
}

// start from the last set they logged, then the model's plan, then a plain default
function initialForm(exercise: LoggedExercise, mode: InputMode): Form {
    const last = exercise.sets.at(-1);
    if (last) return { weight: formatLb(kgToLb(last.weight_kg)), reps: String(last.reps), rir: null };
    if (mode === 'bodyweight') return { weight: '0', reps: String(exercise.prescribed_reps_max ?? DEFAULT_REPS), rir: null };
    const lb = exercise.prescribed_weight_kg !== null ? kgToLb(exercise.prescribed_weight_kg) : DEFAULT_LB;
    return { weight: formatLb(lb), reps: String(exercise.prescribed_reps_max ?? DEFAULT_REPS), rir: null };
}

function setText(weightKg: number, reps: number, mode: InputMode): string {
    const lb = formatLb(kgToLb(weightKg));
    if (mode !== 'bodyweight') return `${lb} lb × ${reps} reps`;
    return weightKg > 0 ? `${reps} reps + ${lb} lb` : `${reps} reps`;
}

// cardio and stretching: no sets to enter, just mark it done
function DoneCheck({ done, busy, onDone, onUndo }: { done: boolean; busy: boolean; onDone: () => void; onUndo: () => void }) {
    const { colors, spacing, radii, typography } = useTheme();
    return (
        <View style={{ alignItems: 'center', gap: spacing.lg, marginTop: spacing.xl }}>
            <Pressable
                onPress={done ? onUndo : onDone}
                disabled={busy}
                accessibilityRole="checkbox"
                accessibilityLabel="Done"
                accessibilityState={{ checked: done, disabled: busy }}
                accessibilityHint={done ? 'Marks it not done' : undefined}
                style={({ pressed }) => ({
                    width: 140,
                    height: 140,
                    borderRadius: radii.pill,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: done ? colors.stepper : colors.surface,
                    opacity: pressed || busy ? 0.8 : 1,
                })}
            >
                <SymbolView name="checkmark" tintColor={done ? colors.stepperText : colors.text} size={56} weight="bold" />
            </Pressable>
            <Text style={[typography.heading, { color: colors.text, fontWeight: '700' }]}>{done ? 'Done' : 'Mark done'}</Text>
            <Text style={[typography.label, { color: colors.textSecondary, textAlign: 'center' }]}>
                {done ? 'Tap the check to undo' : 'No sets to log for this one. It counts toward your workout time'}
            </Text>
        </View>
    );
}

function CircleButton({ icon, label, onPress, disabled, size = 36, bold = false }: {
    icon: SFSymbol;
    label: string;
    onPress: () => void;
    disabled?: boolean;
    size?: number;
    bold?: boolean;
}) {
    const { colors, radii } = useTheme();
    return (
        <Pressable
            onPress={onPress}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled }}
            hitSlop={6}
            style={({ pressed }) => ({
                width: size,
                height: size,
                borderRadius: radii.pill,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.surface,
                opacity: pressed ? 0.7 : 1,
            })}
        >
            <SymbolView name={icon} tintColor={colors.text} weight={bold ? 'bold' : 'regular'} size={size * 0.45} />
        </Pressable>
    );
}

// a set that beat every earlier one of this lift: a success buzz, then a second tap
function recordHaptic() {
    haptics.success();
    setTimeout(() => haptics.bump(), 180);
}

/** "Stuck at 185 lb. Try 3 × 10 at 165?" from /next-set's plateau flag; tap fills the wheels. */
function PlateauCard({ text, note, onApply, onDismiss }: { text: string; note: string; onApply: () => void; onDismiss: () => void }) {
    const { colors, spacing, radii, typography } = useTheme();
    return (
        <Animated.View
            entering={enterUp()}
            exiting={exitFade}
            style={{ flexDirection: 'row', alignItems: 'center', borderRadius: radii.xlSoft, backgroundColor: colors.primarySoft }}
        >
            <Pressable
                onPress={onApply}
                accessibilityRole="button"
                accessibilityLabel={text}
                accessibilityHint="Fills in the lighter weight and reps"
                style={({ pressed }) => ({
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    paddingVertical: spacing.md,
                    paddingLeft: spacing.lg,
                    opacity: pressed ? 0.7 : 1,
                })}
            >
                <SymbolView name="arrow.triangle.2.circlepath" tintColor={colors.link} size={20} />
                <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[typography.label, { color: colors.text, fontWeight: '700' }]}>{text}</Text>
                    {note ? <Text style={[typography.caption, { color: colors.textSecondary }]}>{note}</Text> : null}
                </View>
            </Pressable>
            <Pressable
                onPress={onDismiss}
                accessibilityRole="button"
                accessibilityLabel="Dismiss suggestion"
                hitSlop={8}
                style={{ padding: spacing.md }}
            >
                <SymbolView name="xmark" tintColor={colors.textSecondary} size={12} weight="bold" />
            </Pressable>
        </Animated.View>
    );
}

type LoggerProps = {
    exercise: LoggedExercise;
    index: number;
    total: number;
    onMove: (step: -1 | 1) => void;
};

// keyed by exercise in the screen below, so switching exercises starts a fresh form
function ExerciseLogger({ exercise, index, total, onMove }: LoggerProps) {
    const { colors, spacing, radii, typography } = useTheme();
    const mode = inputMode(exercise);
    const [form, setForm] = useState<Form>(() => initialForm(exercise, mode));
    const [showAdded, setShowAdded] = useState(() => mode === 'bodyweight' && Number(form.weight) > 0);
    const [submitted, setSubmitted] = useState(false);
    const [plateauDismissed, setPlateauDismissed] = useState(false);
    const logSet = useLogSet();
    const removeSet = useRemoveSet();
    // the rest lives at the app level so it keeps running outside the logger; only this workout's
    const savedRest = useRest();
    const rest = savedRest?.workoutId === exercise.workout_id ? savedRest : null;
    // every set of this lift, for the PR badges
    const history = useSetHistory([exercise.exercise_id]);
    const records = useMemo(() => recordSetIds(history.data ?? []), [history.data]);

    const step = exercise.sets.length + 1;
    const target = Math.max(exercise.prescribed_sets ?? DEFAULT_SETS, step);
    const progress = Math.min(1, step / target);
    const suggestion = useNextSet(exercise.exercise_id, step);
    const error = submitted ? validateSet(form, mode) : null;


    const save = () => {
        setSubmitted(true);
        if (validateSet(form, mode)) return;
        // number after the highest live set, since removed sets can leave gaps
        const setIndex = Math.max(0, ...exercise.sets.map((s) => s.set_index)) + 1;
        const rir = form.rir === null ? null : Number(form.rir);
        const set = { set_index: setIndex, weight_kg: lbToKg(Number(form.weight) || 0), reps: Number(form.reps), rir };
        // checked against the history from before this set, since saving refetches it
        const record = isRecord({ ...set, workout_id: exercise.workout_id }, history.data ?? []);
        logSet.mutate(
            { workoutExerciseId: exercise.id, set },
            // effort is per set, so it starts blank again
            {
                onSuccess: () => {
                    if (record) recordHaptic();
                    else haptics.success();
                    setSubmitted(false);
                    setRest({
                        startedAt: Date.now(),
                        seconds: restSeconds({ planned: exercise.rest_seconds, rir, bodyweight: mode === 'bodyweight' }),
                        workoutId: exercise.workout_id,
                    });
                    setForm((f) => ({ ...f, rir: null }));
                },
            },
        );
    };

    // cardio and stretching save one empty set as the done marker, since done = has a set everywhere
    const markDone = () =>
        logSet.mutate(
            { workoutExerciseId: exercise.id, set: { set_index: 1, weight_kg: 0, reps: 0, rir: null } },
            { onSuccess: () => haptics.success() },
        );
    const undoDone = () => exercise.sets.forEach((set) => removeSet.mutate(set.id));

    const confirmRemove = (setId: string, number: number) =>
        Alert.alert(`Remove set ${number}?`, undefined, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Remove', style: 'destructive', onPress: () => removeSet.mutate(setId) },
        ]);

    // the model's read on this lift: a plateau gets a lighter block to try, otherwise a step up
    // from last time shows as an arrow by the weight. weights mean nothing for body weight moves
    const suggested = suggestion.data;
    const nudge = mode === 'weighted' && !plateauDismissed ? plateauNudge(suggested, exercise) : null;
    const stepLb = mode === 'weighted' && !nudge ? progressStepLb(suggested) : null;
    const subtitle = [`Track ${index + 1} of ${total}`, muscleLabel(exercise.muscles)].filter(Boolean).join(' · ');

    const field = (key: NumberField, unit: string, label: string, prefix?: string, trailing?: ReactNode) => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
                {prefix ? <Text style={[SET_NUMBER, { color: colors.text }]}>{prefix}</Text> : null}
                {/* ios inputs don't grow with their text, so an invisible copy sets the width and the input sits on top */}
                <View style={{ flexShrink: 0 }}>
                    <Text style={[SET_NUMBER, { opacity: 0, minWidth: 30 }]}>{form[key] || '0'}</Text>
                    <TextInput
                        value={form[key]}
                        onChangeText={(text) => setForm((f) => ({ ...f, [key]: text }))}
                        keyboardType={key === 'weight' ? 'decimal-pad' : 'number-pad'}
                        inputAccessoryViewID={NUMBER_PAD_DONE}
                        maxLength={key === 'weight' ? 6 : 3}
                        selectTextOnFocus
                        accessibilityLabel={label}
                        style={{
                            position: 'absolute',
                            top: 0,
                            bottom: 0,
                            left: 0,
                            right: -4,
                            fontSize: SET_NUMBER.fontSize,
                            fontWeight: SET_NUMBER.fontWeight,
                            // same digits as the hidden copy that sizes it, or a 1 leaves a gap
                            fontVariant: SET_NUMBER.fontVariant,
                            color: colors.text,
                            padding: 0,
                        }}
                    />
                </View>
                <Text style={[SET_LABEL, { color: colors.text }]}>{unit}</Text>
            </View>
            {trailing}
        </View>
    );

    // "↑ 5 lb from last time": tap to put the suggested weight on the wheel
    const progressArrow =
        stepLb !== null && suggested ? (
            <Pressable
                onPress={() => {
                    haptics.select();
                    setForm((f) => ({ ...f, weight: formatLb(toPlateLb(kgToLb(suggested.suggested.weight_kg))) }));
                }}
                accessibilityRole="button"
                accessibilityLabel={`Up ${formatLb(stepLb)} pounds from last time`}
                accessibilityHint="Uses the suggested weight"
                hitSlop={6}
                style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.xs,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.xs,
                    borderRadius: radii.pill,
                    backgroundColor: colors.primarySoft,
                    opacity: pressed ? 0.7 : 1,
                })}
            >
                <SymbolView name="arrow.up" tintColor={colors.link} size={12} weight="bold" />
                <Text style={[typography.caption, { color: colors.link, fontWeight: '600' }]}>
                    {`${formatLb(stepLb)} lb from last time`}
                </Text>
            </Pressable>
        ) : null;

    return (
        <>
            {/* back on the left, name + track centered on it */}
            <View style={{ width: '90%', alignSelf: 'center', justifyContent: 'center', minHeight: 40, marginTop: spacing.lg }}>
                <View style={{ position: 'absolute', left: 0, zIndex: 1 }}>
                    <CircleButton icon="chevron.left" label="Back" onPress={() => router.back()} size={40} />
                </View>
                <View style={{ alignItems: 'center', paddingHorizontal: 48 }}>
                    <Text
                        accessibilityRole="header"
                        numberOfLines={2}
                        style={[typography.navTitle, { color: colors.text, textAlign: 'center' }]}
                    >
                        {displayName(exercise.exercise_name)}
                    </Text>
                    <Text style={[typography.label, { color: colors.textSecondary, textAlign: 'center' }]}>{subtitle}</Text>
                </View>
            </View>

            <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={{ width: '90%', alignSelf: 'center', paddingTop: 48, gap: spacing.xl }}
                keyboardShouldPersistTaps="handled"
                automaticallyAdjustKeyboardInsets
            >
                {mode === 'done' ? (
                    <DoneCheck
                        done={exercise.sets.length > 0}
                        busy={logSet.isPending || removeSet.isPending}
                        onDone={markDone}
                        onUndo={undoDone}
                    />
                ) : (
                    <>
                    {/* logged sets, faded */}
                    {exercise.sets.map((set, i) => {
                        const pr = records.has(set.id);
                        return (
                        <Animated.View
                            key={set.id}
                            entering={enterUp()}
                            exiting={exitFade}
                            layout={layoutMotion}
                        >
                          {/* faded inside: the entering animation owns the outer view's opacity */}
                          <View style={{ flexDirection: 'row', alignItems: 'center', opacity: 0.5 }}>
                            <View style={{ flex: 1 }}>
                                <Text style={[typography.eyebrow, { color: colors.text }]}>
                                    {set.rir === null ? `SET ${i + 1}` : `SET ${i + 1} · ${set.rir >= 5 ? '5+' : set.rir} MORE IN THE TANK`}
                                </Text>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                                    <Text style={[typography.title, { color: colors.text, fontWeight: '600' }]}>
                                        {setText(set.weight_kg, set.reps, mode)}
                                    </Text>
                                    {pr ? <RecordBadge /> : null}
                                </View>
                            </View>
                            <Pressable
                                onPress={() => confirmRemove(set.id, i + 1)}
                                accessibilityRole="button"
                                accessibilityLabel={`Set ${i + 1} done${pr ? ', personal record' : ''}. Remove`}
                                hitSlop={10}
                                style={{
                                    width: 28,
                                    height: 28,
                                    borderRadius: radii.pill,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    backgroundColor: withAlpha(colors.surface, 0.5),
                                }}
                            >
                                <SymbolView name="checkmark" tintColor={colors.textSecondary} size={12} />
                            </Pressable>
                          </View>
                        </Animated.View>
                        );
                    })}

                    {/* the set being entered */}
                    <View style={{ gap: spacing.sm, marginTop: exercise.sets.length > 0 ? spacing.xl : 0 }}>
                        {nudge ? (
                            <PlateauCard
                                text={nudge.text}
                                note={suggested?.note ?? ''}
                                onApply={() => {
                                    haptics.select();
                                    setForm((f) => ({ ...f, weight: formatLb(nudge.weightLb), reps: String(nudge.reps) }));
                                    setPlateauDismissed(true);
                                }}
                                onDismiss={() => setPlateauDismissed(true)}
                            />
                        ) : null}
                        <Text style={[typography.eyebrow, { color: colors.text }]}>{`SET ${step}`}</Text>
                        {mode === 'bodyweight' ? (
                            <>
                                {field('reps', 'reps', 'Reps')}
                                <WeightWheel
                                    value={Number(form.reps) || 0}
                                    onChange={(reps) => setForm((f) => ({ ...f, reps: String(reps) }))}
                                    step={1}
                                    max={50}
                                    unit="reps"
                                    accessibilityLabel="Reps"
                                />
                                {showAdded ? field('weight', 'lb', 'Added weight', '+') : null}
                                {showAdded ? (
                                    <WeightWheel
                                        value={Number(form.weight) || 0}
                                        onChange={(lb) => setForm((f) => ({ ...f, weight: formatLb(lb) }))}
                                        accessibilityLabel="Added weight"
                                    />
                                ) : null}
                                <Pressable
                                    onPress={() => {
                                        // hiding it drops the weight back to none
                                        if (showAdded) setForm((f) => ({ ...f, weight: '0' }));
                                        setShowAdded(!showAdded);
                                    }}
                                    accessibilityRole="button"
                                    accessibilityLabel={showAdded ? 'Remove weight' : 'Add weight'}
                                    style={({ pressed }) => ({
                                        alignSelf: 'flex-start',
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        gap: spacing.xs,
                                        paddingHorizontal: spacing.lg,
                                        paddingVertical: spacing.sm,
                                        borderRadius: radii.pill,
                                        backgroundColor: colors.surface,
                                        opacity: pressed ? 0.7 : 1,
                                    })}
                                >
                                    <SymbolView name={showAdded ? 'xmark' : 'plus'} tintColor={colors.text} size={12} weight="bold" />
                                    <Text style={[typography.label, { color: colors.text, fontWeight: '700' }]}>
                                        {showAdded ? 'Remove weight' : 'Add weight'}
                                    </Text>
                                </Pressable>
                            </>
                        ) : (
                            <>
                                {field('weight', 'lb', 'Weight', undefined, progressArrow)}
                                <WeightWheel
                                    value={Number(form.weight) || 0}
                                    onChange={(lb) => setForm((f) => ({ ...f, weight: formatLb(lb) }))}
                                />
                                {field('reps', 'reps', 'Reps', '×')}
                                <WeightWheel
                                    value={Number(form.reps) || 0}
                                    onChange={(reps) => setForm((f) => ({ ...f, reps: String(reps) }))}
                                    step={1}
                                    max={50}
                                    unit="reps"
                                    accessibilityLabel="Reps"
                                />
                            </>
                        )}

                        <View style={{ gap: spacing.xs, marginTop: spacing.md }}>
                            <Text style={[typography.label, { color: colors.text, fontWeight: '700' }]}>
                                How many more could you do?{' '}
                                <Text style={{ color: colors.textSecondary, fontWeight: '500' }}>(optional)</Text>
                            </Text>
                            <SegmentedPill
                                options={RIR_OPTIONS}
                                selected={form.rir}
                                onSelect={(rir) => setForm((f) => ({ ...f, rir: f.rir === rir ? null : rir }))}
                                accessibilityLabel="How many more reps you could have done, 0 means none"
                                height={40}
                            />
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                                <Text style={[typography.caption, { color: colors.textSecondary }]}>None</Text>
                                <Text style={[typography.caption, { color: colors.textSecondary }]}>5 or more</Text>
                            </View>
                        </View>
                        {error ? <Text style={[typography.label, { color: colors.danger }]}>{error}</Text> : null}
                        {logSet.error ? (
                            <Text style={[typography.label, { color: colors.danger }]}>{logSet.error.message}</Text>
                        ) : null}

                    </View>
                    </>
                )}
            </ScrollView>

            {rest && mode !== 'done' ? (
                <View style={{ width: '90%', alignSelf: 'center', paddingTop: spacing.md }}>
                    <RestTimer rest={rest} onChange={setRest} nextLabel={`set ${step}`} />
                </View>
            ) : null}

            {/* log the set, prev/next exercise beside it */}
            <View
                style={{
                    width: '90%',
                    alignSelf: 'center',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    paddingTop: spacing.md,
                    paddingBottom: spacing.md,
                }}
            >
                <View style={{ flex: 1 }}>
                    {mode === 'done' ? null : (
                        <Button
                            title={logSet.isPending ? 'Saving…' : `Log set ${step}`}
                            variant="soft"
                            onPress={save}
                            disabled={logSet.isPending}
                        />
                    )}
                </View>
                <CircleButton icon="chevron.up" label="Previous exercise" onPress={() => onMove(-1)} disabled={index === 0} size={44} />
                <CircleButton icon="chevron.down" label="Next exercise" onPress={() => onMove(1)} disabled={index === total - 1} size={44} />
            </View>

            {mode === 'done' ? null : (
                <>
                    {/* progress */}
                    <View style={{ width: '90%', alignSelf: 'center', gap: spacing.sm, paddingBottom: spacing.md }}>
                        <View
                            accessible
                            accessibilityRole="progressbar"
                            accessibilityLabel={`Set ${step} of ${target}`}
                            style={{ height: 4, borderRadius: radii.pill, backgroundColor: withAlpha(colors.stepper, 0.15) }}
                        >
                            <View style={{ width: `${progress * 100}%`, height: '100%', borderRadius: radii.pill, backgroundColor: colors.stepper }} />
                        </View>
                        <Text style={[typography.label, { color: colors.textSecondary }]}>
                            {`Set ${step} of ${target}`}
                        </Text>
                    </View>
                </>
            )}
        </>
    );
}

export default function LogSetsScreen() {
    const { colors, spacing, radii, typography } = useTheme();
    const { workoutId, workoutExerciseId } = useLocalSearchParams<{ workoutId?: string; workoutExerciseId?: string }>();
    const { data: workout, isPending, error, refetch } = useWorkout(workoutId);
    const finish = useFinishWorkout();
    const [rpe, setRpe] = useState<string | null>(null);

    const exercises = workout?.exercises ?? [];
    const index = Math.max(0, exercises.findIndex((e) => e.id === workoutExerciseId));
    const exercise = exercises[index];

    return (
        <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: colors.headerLog }}>
            {isPending ? (
                <ActivityIndicator accessibilityLabel="Loading exercise" style={{ marginTop: spacing.xxl }} />
            ) : error || !exercise ? (
                <View style={{ width: '90%', alignSelf: 'center', gap: spacing.md, marginTop: spacing.xxl }}>
                    <Text style={[typography.body, { color: colors.danger }]}>
                        {error?.message ?? 'Couldn’t find this exercise'}
                    </Text>
                    <Button title={error ? 'Retry' : 'Go back'} variant="secondary" onPress={() => (error ? refetch() : router.back())} />
                </View>
            ) : (
                <>
                    <ExerciseLogger
                        key={exercise.id}
                        exercise={exercise}
                        index={index}
                        total={exercises.length}
                        onMove={(step) => router.setParams({ workoutExerciseId: exercises[index + step]?.id })}
                    />
                    {/* shows up once every exercise has a set, until it's finished */}
                    {workout && isWorkoutDone(workout) && workout.duration_minutes === null ? (
                        <View style={{ width: '90%', alignSelf: 'center', gap: spacing.xs, paddingBottom: spacing.md }}>
                            <Text style={[typography.label, { color: colors.text, fontWeight: '700' }]}>
                                How hard was today?{' '}
                                <Text style={{ color: colors.textSecondary, fontWeight: '500' }}>(optional)</Text>
                            </Text>
                            <SegmentedPill
                                options={RPE_OPTIONS}
                                selected={rpe}
                                onSelect={(value) => setRpe(rpe === value ? null : value)}
                                accessibilityLabel="Session effort, 0 is very easy, 10 is max effort"
                                height={36}
                            />
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.sm }}>
                                <Text style={[typography.caption, { color: colors.textSecondary }]}>Very easy</Text>
                                <Text style={[typography.caption, { color: colors.textSecondary }]}>Max effort</Text>
                            </View>
                            {finish.error ? (
                                <Text style={[typography.label, { color: colors.danger, textAlign: 'center' }]}>
                                    {finish.error.message}
                                </Text>
                            ) : null}
                            <Pressable
                                onPress={() =>
                                    finish.mutate(
                                        { id: workout.id, durationMinutes: workoutMinutes(workout), rpe: rpe === null ? null : Number(rpe) },
                                        {
                                            // the summary screen plays the success buzz
                                            onSuccess: () => {
                                                setRest(null);
                                                router.replace({ pathname: '/workout-summary', params: { workoutId: workout.id } });
                                            },
                                        },
                                    )
                                }
                                disabled={finish.isPending}
                                accessibilityRole="button"
                                style={({ pressed }) => ({
                                    alignItems: 'center',
                                    paddingVertical: spacing.md,
                                    borderRadius: radii.pill,
                                    backgroundColor: colors.stepper,
                                    opacity: pressed || finish.isPending ? 0.8 : 1,
                                })}
                            >
                                <Text style={[typography.body, { color: colors.stepperText, fontWeight: '600' }]}>
                                    {finish.isPending ? 'Finishing…' : 'Finish workout'}
                                </Text>
                            </Pressable>
                        </View>
                    ) : null}
                </>
            )}
        </SafeAreaView>
    );
}

// marks a set that beat every earlier set of the lift
function RecordBadge() {
    const { colors, spacing, radii, typography } = useTheme();
    return (
        <View
            accessible={false}
            style={{ paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radii.pill, backgroundColor: colors.primarySoft }}
        >
            <Text style={[typography.caption, { color: colors.link, fontWeight: '700' }]}>PR</Text>
        </View>
    );
}
