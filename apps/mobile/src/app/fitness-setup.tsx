import { router } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, SegmentedPill, TileRow, type PillOption } from '@/components';
import { useSaveTrainingPreferences } from '@/hooks/useTrainingPreferences';
import { useTheme, type ColorTokens } from '@/theme';
import type { Experience, TrainingGoal, TrainingPreferences } from '@/types/trainingPreferences';

const TOTAL_STEPS = 5;

// answers so far. strings and nulls until picked, turned into TrainingPreferences on save
type Draft = {
    experience: Experience | null;
    goal: TrainingGoal | null;
    daysPerWeek: number | null;
    // 0 = monday. not saved yet, training_preferences has no column for it
    days: number[];
    sessionMinutes: number | null;
};
type DraftErrors = Partial<Record<keyof Draft, string>>;

const EMPTY_DRAFT: Draft = { experience: null, goal: null, daysPerWeek: null, days: [], sessionMinutes: null };

// db defaults for anything the later steps don't set yet
const DEFAULTS: Omit<TrainingPreferences, 'experience' | 'goal' | 'days_per_week' | 'session_minutes'> = {
    split: 'upper_lower',
    equipment: [],
    excluded_muscles: [],
};

function validateStep(step: number, draft: Draft): DraftErrors {
    const errors: DraftErrors = {};
    if (step === 1) {
        if (!draft.experience) errors.experience = 'Pick your experience level';
        if (!draft.goal) errors.goal = 'Pick a goal';
    }
    if (step === 2) {
        if (!draft.daysPerWeek) errors.daysPerWeek = 'Pick how many days';
        else if (draft.days.length !== draft.daysPerWeek)
            errors.days = `Pick ${draft.daysPerWeek} ${draft.daysPerWeek === 1 ? 'day' : 'days'}`;
        if (!draft.sessionMinutes) errors.sessionMinutes = 'Pick a session length';
    }
    return errors;
}

const EXPERIENCE_OPTIONS: PillOption<Experience>[] = [
    { value: 'beginner', label: 'Beginner' },
    { value: 'intermediate', label: 'Intermediate' },
    { value: 'advanced', label: 'Advanced' },
];

const GOAL_OPTIONS: { value: TrainingGoal; title: string; detail: string; icon: SFSymbol; color: keyof ColorTokens }[] = [
    { value: 'hypertrophy', title: 'Build Muscle', detail: '8-12 reps, more sets', icon: 'dumbbell.fill', color: 'goalMuscle' },
    { value: 'strength', title: 'Get Stronger', detail: '3-6 reps, heavier weights', icon: 'figure.strengthtraining.traditional', color: 'goalStrength' },
    { value: 'general_fitness', title: 'General Fitness', detail: 'A bit of everything', icon: 'figure.outdoor.cycle', color: 'goalFitness' },
];

// page title and the "why we ask" text for each step
const STEP_COPY: Record<number, { title: string; why: string }> = {
    2: {
        title: 'When can you train?',
        why: 'Your days and session length decide how your workouts are split up and how many exercises fit in each one.',
    },
    1: {
        title: 'Experience?',
        why: 'Your experience sets how much volume you start with and how fast the weights go up. Your goal decides the rep ranges in your workouts.',
    },
};

function CheckCircle({ checked }: { checked: boolean }) {
    const { colors, radii } = useTheme();
    return (
        <View
            style={{
                width: 28,
                height: 28,
                borderRadius: radii.pill,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: checked ? 0 : 1.5,
                borderColor: colors.chipBorder,
                backgroundColor: checked ? colors.stepper : 'transparent',
            }}
        >
            {checked ? <SymbolView name="checkmark" tintColor={colors.stepperText} size={13} weight="bold" /> : null}
        </View>
    );
}

function ExperienceStep({ draft, errors, onChange }: StepProps) {
    const { colors, spacing, typography } = useTheme();
    return (
        <View style={{ gap: spacing.md }}>
            <View style={{ width: '90%', alignSelf: 'center', gap: spacing.sm }}>
                <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>Experience?</Text>
                <SegmentedPill
                    options={EXPERIENCE_OPTIONS}
                    selected={draft.experience}
                    onSelect={(experience) => onChange({ experience })}
                    accessibilityLabel="Experience"
                />
                {errors.experience ? <ErrorText>{errors.experience}</ErrorText> : null}
            </View>

            <View style={{ width: '90%', alignSelf: 'center', marginTop: spacing.md }}>
                <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>Training Goals?</Text>
                <Text style={[typography.caption, { color: colors.textMuted }]}>Pick one</Text>
            </View>

            <View accessibilityRole="radiogroup" accessibilityLabel="Training goal" style={{ gap: spacing.sm }}>
                {GOAL_OPTIONS.map((option) => {
                    const checked = draft.goal === option.value;
                    return (
                        <Pressable
                            key={option.value}
                            onPress={() => onChange({ goal: option.value })}
                            accessibilityRole="radio"
                            accessibilityLabel={`${option.title}, ${option.detail}`}
                            accessibilityState={{ checked }}
                        >
                            <TileRow color={colors[option.color]} icon={option.icon} right={<CheckCircle checked={checked} />}>
                                <Text style={[typography.body, { color: colors.text, fontWeight: '600' }]}>{option.title}</Text>
                                <Text style={[typography.caption, { color: colors.textMuted }]}>{option.detail}</Text>
                            </TileRow>
                        </Pressable>
                    );
                })}
            </View>
            {errors.goal ? (
                <View style={{ width: '90%', alignSelf: 'center' }}>
                    <ErrorText>{errors.goal}</ErrorText>
                </View>
            ) : null}
        </View>
    );
}

type StepProps = { draft: Draft; errors: DraftErrors; onChange: (patch: Partial<Draft>) => void };

const DAY_COUNT_OPTIONS: PillOption<string>[] = ['1', '2', '3', '4', '5', '6'].map((n) => ({ value: n, label: n }));
const WEEKDAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const SESSION_MINUTES = [30, 45, 60, 75, 90, 120];

// day of the month for each day of this week, monday first
function thisWeekDates(now: Date = new Date()): number[] {
    const monday = new Date(now);
    monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        return d.getDate();
    });
}

const HEX_GAP = 8;
const HEX_BORDER = 1.5;

// sharp pointy-top hexagon from three overlapping rectangles turned 0, 60 and 120 degrees.
// side is the length of one edge, the hexagon is sqrt(3) * side wide and 2 * side tall
function HexShape({ side, color }: { side: number; color: string }) {
    const w = Math.sqrt(3) * side;
    return (
        <>
            {[0, 60, 120].map((deg) => (
                <View
                    key={deg}
                    style={{
                        position: 'absolute',
                        width: w,
                        height: side,
                        backgroundColor: color,
                        transform: [{ rotate: `${deg}deg` }],
                    }}
                />
            ))}
        </>
    );
}

type HexProps = { label: string; selected: boolean; onPress: () => void; side: number };

// white with a thin outline, or solid black when picked. the outline is a gray hexagon with a
// slightly smaller white one on top
function Hexagon({ label, selected, onPress, side }: HexProps) {
    const { colors, typography } = useTheme();
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="radio"
            accessibilityLabel={`${label} minutes`}
            accessibilityState={{ checked: selected }}
            style={{ width: Math.sqrt(3) * side, height: 2 * side, alignItems: 'center', justifyContent: 'center' }}
        >
            <HexShape side={side} color={selected ? colors.stepper : colors.chipBorder} />
            {selected ? null : <HexShape side={side - (2 * HEX_BORDER) / Math.sqrt(3)} color={colors.surface} />}
            <Text style={[typography.body, { color: selected ? colors.stepperText : colors.text, fontWeight: '700' }]}>
                {label}
            </Text>
        </Pressable>
    );
}

function ScheduleStep({ draft, errors, onChange }: StepProps) {
    const { colors, spacing, radii, typography } = useTheme();
    const dates = thisWeekDates();
    const max = draft.daysPerWeek ?? 7;
    // honeycomb is 3.5 hexagons wide (the second row is shifted half of one), sized to fill the width
    const { width: screenWidth } = useWindowDimensions();
    const hexW = (screenWidth * 0.9 - 2.5 * HEX_GAP) / 3.5;
    const hexSide = hexW / Math.sqrt(3);

    const pickCount = (value: string) => {
        const daysPerWeek = Number(value);
        // fewer days than already picked keeps the first ones
        onChange({ daysPerWeek, days: draft.days.slice(0, daysPerWeek) });
    };

    const toggleDay = (day: number) => {
        if (draft.days.includes(day)) onChange({ days: draft.days.filter((d) => d !== day) });
        else if (draft.days.length < max) onChange({ days: [...draft.days, day].sort() });
    };

    const hexRows = [SESSION_MINUTES.slice(0, 3), SESSION_MINUTES.slice(3)];

    return (
        <View style={{ width: '90%', alignSelf: 'center', gap: spacing.sm }}>
            <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>Lifting days per week</Text>
            <SegmentedPill
                options={DAY_COUNT_OPTIONS}
                selected={draft.daysPerWeek ? String(draft.daysPerWeek) : null}
                onSelect={pickCount}
                accessibilityLabel="Lifting days per week"
                height={40}
            />
            {errors.daysPerWeek ? <ErrorText>{errors.daysPerWeek}</ErrorText> : null}

            <Text style={[typography.body, { color: colors.text, fontWeight: '700', marginTop: spacing.md }]}>Which days?</Text>
            <View style={{ flexDirection: 'row', gap: spacing.xs }}>
                {WEEKDAY_LETTERS.map((letter, day) => {
                    const selected = draft.days.includes(day);
                    return (
                        <Pressable
                            key={day}
                            onPress={() => toggleDay(day)}
                            accessibilityRole="checkbox"
                            accessibilityLabel={['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][day]}
                            accessibilityState={{ checked: selected }}
                            style={{
                                flex: 1,
                                alignItems: 'center',
                                gap: 2,
                                paddingTop: spacing.md,
                                paddingBottom: spacing.xxl,
                                borderRadius: radii.pill,
                                borderWidth: selected ? 0 : 1.5,
                                borderColor: colors.chipBorder,
                                backgroundColor: selected ? colors.stepper : colors.surface,
                            }}
                        >
                            <Text style={[typography.caption, { color: selected ? colors.stepperText : colors.textMuted, fontWeight: '700' }]}>
                                {letter}
                            </Text>
                            <Text style={[typography.body, { color: selected ? colors.stepperText : colors.text, fontWeight: '700' }]}>
                                {dates[day]}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>
            {errors.days ? <ErrorText>{errors.days}</ErrorText> : null}

            <Text style={[typography.body, { color: colors.text, fontWeight: '700', marginTop: spacing.lg }]}>Session length?</Text>
            {/* honeycomb: second row shifted half a hexagon right and tucked up into the first */}
            <View accessibilityRole="radiogroup" accessibilityLabel="Session length in minutes">
                {hexRows.map((row, r) => (
                    <View
                        key={r}
                        style={{
                            flexDirection: 'row',
                            gap: HEX_GAP,
                            marginLeft: r === 1 ? (hexW + HEX_GAP) / 2 : 0,
                            // rows of pointy-top hexagons sit 1.5 sides apart, the gap runs along the slanted edges
                            marginTop: r === 1 ? -hexSide / 2 + HEX_GAP * 0.87 : 0,
                        }}
                    >
                        {row.map((minutes) => (
                            <Hexagon
                                key={minutes}
                                label={String(minutes)}
                                selected={draft.sessionMinutes === minutes}
                                onPress={() => onChange({ sessionMinutes: minutes })}
                                side={hexSide}
                            />
                        ))}
                    </View>
                ))}
            </View>
            {errors.sessionMinutes ? <ErrorText>{errors.sessionMinutes}</ErrorText> : null}
        </View>
    );
}

function ErrorText({ children }: { children: ReactNode }) {
    const { colors, typography } = useTheme();
    return <Text style={[typography.caption, { color: colors.danger }]}>{children}</Text>;
}

// shown the first time someone opens the train tab, saves training_preferences at the end
export default function FitnessSetupScreen() {
    const { colors, spacing, radii, typography } = useTheme();
    const insets = useSafeAreaInsets();
    const [step, setStep] = useState(1);
    const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
    const [submitted, setSubmitted] = useState(false);
    const save = useSaveTrainingPreferences();

    const errors = submitted ? validateStep(step, draft) : {};
    const copy = STEP_COPY[step] ?? { title: `Step ${step}`, why: '' };

    const change = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

    const back = () => {
        setSubmitted(false);
        // first step leaves training setup for the today tab, it shows again next time train opens
        if (step === 1) router.navigate('/');
        else setStep(step - 1);
    };

    const next = () => {
        setSubmitted(true);
        if (Object.keys(validateStep(step, draft)).length > 0) return;
        setSubmitted(false);
        if (step < TOTAL_STEPS) {
            setStep(step + 1);
            return;
        }
        if (!draft.experience || !draft.goal || !draft.daysPerWeek || !draft.sessionMinutes) return;
        save.mutate(
            {
                ...DEFAULTS,
                experience: draft.experience,
                goal: draft.goal,
                days_per_week: draft.daysPerWeek,
                session_minutes: draft.sessionMinutes,
            },
            { onSuccess: () => router.replace('/train') },
        );
    };

    return (
        <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.headerTrain }}>
            <View style={{ width: '90%', alignSelf: 'center', marginTop: spacing.sm, gap: spacing.md }}>
                {/* back + title */}
                <View style={{ justifyContent: 'center', minHeight: 32 }}>
                    <Pressable
                        onPress={back}
                        accessibilityRole="button"
                        accessibilityLabel="Back"
                        hitSlop={12}
                        style={{ position: 'absolute', left: 0, zIndex: 1 }}
                    >
                        <SymbolView name="chevron.left" tintColor={colors.text} size={22} />
                    </Pressable>
                    <Text accessibilityRole="header" style={[typography.lead, { color: colors.text, fontWeight: '700', textAlign: 'center' }]}>
                        Set Up Training
                    </Text>
                </View>

                {/* progress in fifths */}
                <View
                    accessible
                    accessibilityRole="progressbar"
                    accessibilityLabel={`Step ${step} of ${TOTAL_STEPS}`}
                    style={{ flexDirection: 'row', gap: spacing.xs }}
                >
                    {Array.from({ length: TOTAL_STEPS }, (_, i) => (
                        <View
                            key={i}
                            style={{ flex: 1, height: 6, borderRadius: radii.pill, backgroundColor: i < step ? colors.link : colors.surface }}
                        />
                    ))}
                </View>

                {/* page title + step count */}
                <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: spacing.sm }}>
                    <Text style={[typography.title, { color: colors.text }]}>{copy.title}</Text>
                    <Text style={[typography.caption, { color: colors.textMuted, fontWeight: '600' }]}>{`Step ${step} of ${TOTAL_STEPS}`}</Text>
                </View>

                {/* why we ask */}
                <View style={{ minHeight: 120, padding: spacing.lg, borderRadius: radii.xlSoft, backgroundColor: colors.surface, gap: spacing.sm }}>
                    <Text style={[typography.caption, { color: colors.link, fontWeight: '600' }]}>Why we ask</Text>
                    <Text style={[typography.caption, { color: colors.textSecondary }]}>{copy.why}</Text>
                </View>
            </View>

            {/* white sheet */}
            <View
                style={{
                    flex: 1,
                    marginTop: spacing.sm,
                    backgroundColor: colors.surface,
                    borderTopLeftRadius: radii.sheet,
                    borderTopRightRadius: radii.sheet,
                }}
            >
                <ScrollView contentContainerStyle={{ paddingTop: spacing.xl, paddingBottom: spacing.lg }}>
                    {step === 1 ? (
                        <ExperienceStep draft={draft} errors={errors} onChange={change} />
                    ) : step === 2 ? (
                        <ScheduleStep draft={draft} errors={errors} onChange={change} />
                    ) : (
                        <Text style={[typography.body, { width: '90%', alignSelf: 'center', color: colors.textMuted }]}>
                            Coming next
                        </Text>
                    )}
                </ScrollView>

                <View style={{ width: '90%', alignSelf: 'center', gap: spacing.sm, paddingBottom: Math.max(insets.bottom, spacing.lg) }}>
                    {save.isError ? (
                        <Text accessibilityRole="alert" style={[typography.caption, { color: colors.danger, textAlign: 'center' }]}>
                            {save.error.message}
                        </Text>
                    ) : null}
                    <Button
                        title={step === TOTAL_STEPS ? 'Finish' : 'Continue'}
                        variant="soft"
                        onPress={next}
                        disabled={save.isPending}
                    />
                </View>
            </View>
        </SafeAreaView>
    );
}
