import { router } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useState, type ReactNode } from 'react';
import { ActionSheetIOS, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, SegmentedPill, TileRow, type PillOption } from '@/components';
import { useSaveTrainingPreferences } from '@/hooks/useTrainingPreferences';
import { useTheme, type ColorTokens } from '@/theme';
import type { Experience, Split, TrainingGoal } from '@/types/trainingPreferences';

const TOTAL_STEPS = 5;

// answers so far. strings and nulls until picked, turned into TrainingPreferences on save
type Draft = {
    experience: Experience | null;
    goal: TrainingGoal | null;
    daysPerWeek: number | null;
    // 0 = monday. not saved yet, training_preferences has no column for it
    days: number[];
    sessionMinutes: number | null;
    equipment: EquipmentKey[];
    // empty equipment = body weight, so track whether they've picked yet
    equipmentTouched: boolean;
    avoid: AreaKey[];
    // null keeps the suggested split for their day count
    split: Split | null;
    // per day focus picked by hand, keyed by day (0 = monday). not saved, no column for it
    dayFocus: Partial<Record<number, Focus>>;
};
type DraftErrors = Partial<Record<keyof Draft, string>>;

const EMPTY_DRAFT: Draft = {
    experience: null,
    goal: null,
    daysPerWeek: null,
    days: [],
    sessionMinutes: null,
    equipment: [],
    equipmentTouched: false,
    avoid: [],
    split: null,
    dayFocus: {},
};

// equipment hexagons, and the exercise catalog's equipment values each one covers.
// pull up bar and bench aren't in the catalog, so they're saved as their own values
const EQUIPMENT = {
    dumbbells: { label: 'Dumbbells', values: ['dumbbell'] },
    barbell: { label: 'Barbell', values: ['barbell', 'ez_barbell', 'olympic_barbell', 'trap_bar'] },
    cables: { label: 'Cables', values: ['cable'] },
    machines: { label: 'Machines', values: ['leverage_machine', 'smith_machine', 'sled_machine', 'assisted'] },
    kettlebell: { label: 'Kettlebell', values: ['kettlebell'] },
    bands: { label: 'Bands', values: ['resistance_band'] },
    pullUpBar: { label: 'Pull up bar', values: ['pull_up_bar'] },
    bench: { label: 'Bench', values: ['bench'] },
} as const;
type EquipmentKey = keyof typeof EQUIPMENT;

const EQUIPMENT_ROWS: EquipmentKey[][] = [
    ['dumbbells', 'barbell', 'cables', 'machines'],
    ['kettlebell', 'bands', 'pullUpBar'],
    ['bench'],
];

type EquipmentPreset = 'full' | 'home' | 'bodyweight';
const PRESET_OPTIONS: PillOption<EquipmentPreset>[] = [
    { value: 'full', label: 'Full Gym' },
    { value: 'home', label: 'Home Gym' },
    { value: 'bodyweight', label: 'Body Weight' },
];
const PRESETS: Record<EquipmentPreset, EquipmentKey[]> = {
    full: ['dumbbells', 'barbell', 'cables', 'machines', 'kettlebell', 'bands', 'pullUpBar', 'bench'],
    home: ['dumbbells', 'kettlebell', 'bands', 'pullUpBar', 'bench'],
    bodyweight: [],
};

// which preset the picked equipment matches exactly, if any
function matchingPreset(equipment: EquipmentKey[]): EquipmentPreset | null {
    const picked = [...equipment].sort().join();
    return (Object.keys(PRESETS) as EquipmentPreset[]).find((p) => [...PRESETS[p]].sort().join() === picked) ?? null;
}

// body areas to avoid, the catalog muscles each one covers, and its tile color. joints with no
// muscle in the catalog are saved as their own values
const AREAS = {
    neck: { label: 'Neck', values: ['upper_traps'], color: 'bodyUpper' },
    shoulder: { label: 'Shoulder', values: ['front_delts', 'side_delts', 'rear_delts'], color: 'bodyUpper' },
    chest: { label: 'Chest', values: ['chest'], color: 'bodyUpper' },
    bicep: { label: 'Bicep', values: ['biceps'], color: 'bodyArms' },
    elbow: { label: 'Elbow', values: ['elbow'], color: 'bodyArms' },
    forearm: { label: 'Forearm', values: ['forearms'], color: 'bodyArms' },
    wrist: { label: 'Wrist', values: ['wrist'], color: 'bodyArms' },
    lowerBack: { label: 'Lower back', values: ['lower_back'], color: 'bodyCore' },
    core: { label: 'Core', values: ['abs', 'obliques'], color: 'bodyCore' },
    hip: { label: 'Hip', values: ['hip'], color: 'bodyCore' },
    glute: { label: 'Glute', values: ['glutes'], color: 'bodyCore' },
    hamstring: { label: 'Hamstring', values: ['hamstrings'], color: 'bodyLegs' },
    knee: { label: 'Knee', values: ['knee'], color: 'bodyLegs' },
    calf: { label: 'Calf', values: ['calves'], color: 'bodyLegs' },
    groin: { label: 'Groin', values: ['adductors'], color: 'bodyCore' },
    foot: { label: 'Foot', values: ['foot'], color: 'bodyLegs' },
    hand: { label: 'Hand', values: ['hand'], color: 'bodyArms' },
    acl: { label: 'ACL', values: ['acl'], color: 'bodyLegs' },
} as const satisfies Record<string, { label: string; values: readonly string[]; color: keyof ColorTokens }>;
type AreaKey = keyof typeof AREAS;
const AREA_KEYS = Object.keys(AREAS) as AreaKey[];

// split into honeycomb rows
function honeycombRows<T>(items: T[]): T[][] {
    const rows: T[][] = [];
    for (let i = 0; i < items.length; ) {
        const size = rows.length % 2 === 0 ? 4 : 3;
        rows.push(items.slice(i, i + size));
        i += size;
    }
    return rows;
}

// everyone has body weight, so it's always included
function equipmentValues(equipment: EquipmentKey[]): string[] {
    return ['body_weight', ...equipment.flatMap((key) => EQUIPMENT[key].values)];
}

// db defaults for anything the later steps don't set yet
// what a day trains, and its letter on the day pills
const FOCUS = {
    full: { label: 'Full body', letter: 'F', icon: 'figure.strengthtraining.functional' },
    upper: { label: 'Upper body', letter: 'U', icon: 'figure.arms.open' },
    lower: { label: 'Lower body', letter: 'L', icon: 'figure.step.training' },
    push: { label: 'Push', letter: 'Pu', icon: 'figure.strengthtraining.traditional' },
    pull: { label: 'Pull', letter: 'Pl', icon: 'figure.climbing' },
    legs: { label: 'Legs', letter: 'Lg', icon: 'figure.run' },
    chest: { label: 'Chest', letter: 'C', icon: 'dumbbell.fill' },
    back: { label: 'Back', letter: 'B', icon: 'figure.rower' },
    shoulders: { label: 'Shoulders', letter: 'S', icon: 'figure.cross.training' },
    arms: { label: 'Arms', letter: 'A', icon: 'figure.boxing' },
} as const satisfies Record<string, { label: string; letter: string; icon: SFSymbol }>;
type Focus = keyof typeof FOCUS;
const FOCUS_KEYS = Object.keys(FOCUS) as Focus[];

// each split's day pattern, repeated across the picked days
const SPLITS: Record<Split, { label: string; pattern: Focus[] }> = {
    full_body: { label: 'Full Body', pattern: ['full'] },
    upper_lower: { label: 'Upper / Lower', pattern: ['upper', 'lower'] },
    push_pull_legs: { label: 'Push / Pull / Legs', pattern: ['push', 'pull', 'legs'] },
    ppl_upper_lower: { label: 'PPL + Upper / Lower', pattern: ['push', 'pull', 'legs', 'upper', 'lower'] },
    bro_split: { label: 'Bro Split', pattern: ['chest', 'back', 'legs', 'shoulders', 'arms'] },
};
const SPLIT_KEYS = Object.keys(SPLITS) as Split[];

function suggestedSplit(daysPerWeek: number): Split {
    if (daysPerWeek <= 3) return 'full_body';
    if (daysPerWeek === 4) return 'upper_lower';
    if (daysPerWeek === 5) return 'ppl_upper_lower';
    return 'push_pull_legs';
}

// focus for each picked day, hand picked ones win over the split's pattern
function dayFocuses(draft: Draft, split: Split): Map<number, Focus> {
    const pattern = SPLITS[split].pattern;
    return new Map(draft.days.map((day, i) => [day, draft.dayFocus[day] ?? pattern[i % pattern.length]]));
}

function pickFrom<T extends string>(title: string, values: T[], label: (value: T) => string, onPick: (value: T) => void) {
    ActionSheetIOS.showActionSheetWithOptions(
        { title, options: [...values.map(label), 'Cancel'], cancelButtonIndex: values.length },
        (i) => {
            if (i < values.length) onPick(values[i]);
        },
    );
}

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
    if (step === 3 && !draft.equipmentTouched) errors.equipment = 'Pick your equipment, or Body Weight if you have none';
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
const STEP_COPY: Record<number, { title: string; why: string; optional?: boolean }> = {
    1: {
        title: 'Experience?',
        why: 'Your experience sets how much volume you start with and how fast the weights go up. Your goal decides the rep ranges in your workouts.',
    },
    2: {
        title: 'When can you train?',
        why: 'Your days and session length decide how your workouts are split up and how many exercises fit in each one.',
    },
    4: {
        title: 'Anything to avoid?',
        optional: true,
        why: 'We skip exercises that load these areas, so you can train around an injury or soreness. You can leave this empty.',
    },
    5: {
        title: 'Set up your split!',
        optional: true,
        why: 'Your split decides which muscles each day trains. We picked one that fits your days, but you can change it or any single day.',
    },
    3: {
        title: 'What can you train with?',
        why: 'We only suggest exercises you can actually do with what you have. Body weight exercises are always included.',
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
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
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
const BADGE = 26;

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

type HexProps = {
    label: string;
    selected: boolean;
    onPress: () => void;
    side: number;
    accessibilityLabel?: string;
    multi?: boolean;
    fill?: string;
};

function Hexagon({ label, selected, onPress, side, accessibilityLabel, multi = false, fill }: HexProps) {
    const { colors, radii, typography } = useTheme();
    const width = Math.sqrt(3) * side;
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole={multi ? 'checkbox' : 'radio'}
            accessibilityLabel={accessibilityLabel ?? label}
            accessibilityState={{ checked: selected }}
            style={{ width, height: 2 * side, alignItems: 'center', justifyContent: 'center', zIndex: selected ? 1 : 0 }}
        >
            <HexShape side={side} color={selected ? colors.stepper : (fill ?? colors.chipBorder)} />
            {selected || fill ? null : <HexShape side={side - (2 * HEX_BORDER) / Math.sqrt(3)} color={colors.surface} />}
            {multi && selected ? (
                <View
                    style={{
                        position: 'absolute',
                        left: width / 2 + (Math.sqrt(3) / 4) * side - BADGE / 2,
                        top: side / 4 - BADGE / 2,
                        width: BADGE,
                        height: BADGE,
                        borderRadius: radii.pill,
                        borderWidth: 2,
                        borderColor: colors.surface,
                        backgroundColor: colors.progressGood,
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}
                >
                    <SymbolView name="checkmark" tintColor={colors.onPrimarySoft} size={12} weight="bold" />
                </View>
            ) : null}
            <Text
                numberOfLines={2}
                style={[
                    multi ? typography.caption : typography.body,
                    {
                        color: selected ? colors.stepperText : colors.text,
                        fontWeight: '700',
                        textAlign: 'center',
                        maxWidth: width * 0.9,
                    },
                ]}
            >
                {label}
            </Text>
        </Pressable>
    );
}

function ScheduleStep({ draft, errors, onChange }: StepProps) {
    const { colors, spacing, radii, typography } = useTheme();
    const dates = thisWeekDates();
    const max = draft.daysPerWeek ?? 7;
    const { width: screenWidth } = useWindowDimensions();
    const hexW = (screenWidth * 0.9 - 2.5 * HEX_GAP) / 3.5;
    const hexSide = hexW / Math.sqrt(3);

    const pickCount = (value: string) => {
        const daysPerWeek = Number(value);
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
                            accessibilityLabel={WEEKDAY_NAMES[day]}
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
            <View accessibilityRole="radiogroup" accessibilityLabel="Session length in minutes">
                {hexRows.map((row, r) => (
                    <View
                        key={r}
                        style={{
                            flexDirection: 'row',
                            gap: HEX_GAP,
                            marginLeft: r === 1 ? (hexW + HEX_GAP) / 2 : 0,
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
                                accessibilityLabel={`${minutes} minutes`}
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

function EquipmentStep({ draft, onChange, errors }: StepProps) {
    const { colors, spacing, typography } = useTheme();
    const { width: screenWidth } = useWindowDimensions();
    const hexW = (screenWidth * 0.9 - 3 * HEX_GAP) / 4;
    const hexSide = hexW / Math.sqrt(3);

    const toggle = (key: EquipmentKey) =>
        onChange({
            equipment: draft.equipment.includes(key) ? draft.equipment.filter((k) => k !== key) : [...draft.equipment, key],
            equipmentTouched: true,
        });

    return (
        <View style={{ width: '90%', alignSelf: 'center', gap: spacing.sm }}>
            <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>Quick select</Text>
            <SegmentedPill
                options={PRESET_OPTIONS}
                // lights up only while the hexagons match a preset exactly
                selected={draft.equipmentTouched ? matchingPreset(draft.equipment) : null}
                onSelect={(preset) => onChange({ equipment: [...PRESETS[preset]], equipmentTouched: true })}
                accessibilityLabel="Quick select equipment"
                height={40}
            />

            <View accessibilityLabel="Equipment" style={{ marginTop: spacing.md }}>
                {EQUIPMENT_ROWS.map((row, r) => (
                    <View
                        key={r}
                        style={{
                            flexDirection: 'row',
                            gap: HEX_GAP,
                            marginLeft: r % 2 === 1 ? (hexW + HEX_GAP) / 2 : 0,
                            marginTop: r > 0 ? -hexSide / 2 + HEX_GAP * 0.87 : 0,
                        }}
                    >
                        {row.map((key) => (
                            <Hexagon
                                key={key}
                                label={EQUIPMENT[key].label}
                                selected={draft.equipment.includes(key)}
                                onPress={() => toggle(key)}
                                side={hexSide}
                                multi
                            />
                        ))}
                    </View>
                ))}
            </View>
            {errors.equipment ? <ErrorText>{errors.equipment}</ErrorText> : null}
        </View>
    );
}

function AvoidStep({ draft, onChange }: StepProps) {
    const { colors, spacing, radii, typography } = useTheme();
    const [query, setQuery] = useState('');
    const { width: screenWidth } = useWindowDimensions();
    const hexW = (screenWidth * 0.9 - 3 * HEX_GAP) / 4;
    const hexSide = hexW / Math.sqrt(3);

    const q = query.trim().toLowerCase();
    const shown = AREA_KEYS.filter((key) => AREAS[key].label.toLowerCase().includes(q));

    const toggle = (key: AreaKey) =>
        onChange({ avoid: draft.avoid.includes(key) ? draft.avoid.filter((k) => k !== key) : [...draft.avoid, key] });

    return (
        <View style={{ width: '90%', alignSelf: 'center', gap: spacing.md }}>
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    paddingHorizontal: spacing.lg,
                    borderRadius: radii.pill,
                    borderWidth: 1,
                    borderColor: colors.chipBorder,
                }}
            >
                <SymbolView name="magnifyingglass" tintColor={colors.textMuted} size={16} />
                <TextInput
                    value={query}
                    onChangeText={setQuery}
                    accessibilityLabel="Search body areas"
                    autoCorrect={false}
                    clearButtonMode="while-editing"
                    returnKeyType="search"
                    style={[typography.body, { flex: 1, color: colors.text, paddingVertical: spacing.sm }]}
                />
            </View>

            {shown.length === 0 ? (
                <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center' }]}>No matches</Text>
            ) : (
                <View accessibilityLabel="Body areas to avoid">
                    {honeycombRows(shown).map((row, r) => (
                        <View
                            key={r}
                            style={{
                                flexDirection: 'row',
                                gap: HEX_GAP,
                                marginLeft: r % 2 === 1 ? (hexW + HEX_GAP) / 2 : 0,
                                marginTop: r > 0 ? -hexSide / 2 + HEX_GAP * 0.87 : 0,
                            }}
                        >
                            {row.map((key) => (
                                <Hexagon
                                    key={key}
                                    label={AREAS[key].label}
                                    selected={draft.avoid.includes(key)}
                                    onPress={() => toggle(key)}
                                    side={hexSide}
                                    fill={colors[AREAS[key].color]}
                                    multi
                                />
                            ))}
                        </View>
                    ))}
                </View>
            )}
        </View>
    );
}

// day tabs cycle through these
const DAY_TILE_COLORS: (keyof ColorTokens)[] = ['goalMuscle', 'goalStrength', 'goalFitness', 'dayTile4'];

function SplitStep({ draft, onChange }: StepProps) {
    const { colors, spacing, radii, typography } = useTheme();
    const daysPerWeek = draft.daysPerWeek ?? draft.days.length;
    const suggested = suggestedSplit(daysPerWeek);
    const split = draft.split ?? suggested;
    const focuses = dayFocuses(draft, split);
    const dayWord = daysPerWeek === 1 ? 'day' : 'days';

    // a new split starts the days over from its pattern
    const chooseSplit = () =>
        pickFrom('Split', SPLIT_KEYS, (key) => SPLITS[key].label, (key) => onChange({ split: key, dayFocus: {} }));

    const chooseFocus = (day: number) =>
        pickFrom(WEEKDAY_NAMES[day], FOCUS_KEYS, (key) => FOCUS[key].label, (focus) =>
            onChange({ dayFocus: { ...draft.dayFocus, [day]: focus } }),
        );

    return (
        <View style={{ gap: spacing.md }}>
            <View style={{ width: '90%', alignSelf: 'center', gap: spacing.sm }}>
                <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>Splits</Text>

                <View style={{ padding: spacing.lg, borderRadius: radii.xlSoft, backgroundColor: colors.splitCard, gap: spacing.md }}>
                    <View
                        style={{
                            alignSelf: 'flex-start',
                            paddingHorizontal: spacing.md,
                            paddingVertical: spacing.xs,
                            borderRadius: radii.pill,
                            backgroundColor: colors.splitGlass,
                        }}
                    >
                        <Text style={[typography.caption, { color: colors.onSplitCard, fontWeight: '600' }]}>
                            {split === suggested ? `Suggested for your ${daysPerWeek} ${dayWord}` : `Your ${daysPerWeek} ${dayWord}`}
                        </Text>
                    </View>

                    <Text style={[typography.title, { color: colors.onSplitCard }]}>{SPLITS[split].label}</Text>

                    <Pressable
                        onPress={chooseSplit}
                        accessibilityRole="button"
                        accessibilityLabel={`Split, ${SPLITS[split].label}`}
                        accessibilityHint="Pick a different split"
                        style={{
                            alignSelf: 'flex-start',
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.xs,
                            paddingHorizontal: spacing.md,
                            paddingVertical: spacing.xs,
                            borderRadius: radii.pill,
                            backgroundColor: colors.splitGlassStrong,
                        }}
                    >
                        <Text style={[typography.caption, { color: colors.onSplitCard, fontWeight: '600' }]}>{`${daysPerWeek} ${dayWord}`}</Text>
                        <SymbolView name="chevron.right" tintColor={colors.onSplitCard} size={10} weight="bold" />
                        <Text style={[typography.caption, { color: colors.onSplitCard, fontWeight: '600' }]}>{SPLITS[split].label}</Text>
                        <SymbolView name="chevron.down" tintColor={colors.onSplitCard} size={10} weight="bold" />
                    </Pressable>

                    <View style={{ flexDirection: 'row', gap: spacing.xs }}>
                        {WEEKDAY_LETTERS.map((letter, day) => {
                            const focus = focuses.get(day);
                            const ink = focus ? colors.stepperText : colors.onSplitCard;
                            return (
                                <View
                                    key={day}
                                    accessible
                                    accessibilityLabel={`${WEEKDAY_NAMES[day]}, ${focus ? FOCUS[focus].label : 'rest'}`}
                                    style={{
                                        flex: 1,
                                        alignItems: 'center',
                                        gap: 2,
                                        paddingTop: spacing.md,
                                        paddingBottom: spacing.xl,
                                        borderRadius: radii.pill,
                                        backgroundColor: focus ? colors.stepper : colors.splitGlass,
                                    }}
                                >
                                    <Text style={[typography.caption, { color: ink, fontWeight: '700' }]}>{letter}</Text>
                                    <Text style={[typography.body, { color: ink, fontWeight: '700' }]}>
                                        {focus ? FOCUS[focus].letter : '-'}
                                    </Text>
                                </View>
                            );
                        })}
                    </View>
                </View>

                <Text style={[typography.body, { color: colors.text, fontWeight: '700', marginTop: spacing.md }]}>Prefer something else?</Text>
            </View>

            <View style={{ gap: spacing.sm }}>
                {draft.days.map((day, i) => {
                    const focus = focuses.get(day) ?? 'full';
                    return (
                        <Pressable
                            key={day}
                            onPress={() => chooseFocus(day)}
                            accessibilityRole="button"
                            accessibilityLabel={`${WEEKDAY_NAMES[day]}, ${FOCUS[focus].label}`}
                            accessibilityHint="Change what this day trains"
                        >
                            <TileRow
                                color={colors[DAY_TILE_COLORS[i % DAY_TILE_COLORS.length]]}
                                icon={FOCUS[focus].icon}
                                right={<SymbolView name="chevron.down" tintColor={colors.text} size={18} weight="bold" />}
                            >
                                <Text style={[typography.body, { color: colors.text, fontWeight: '600' }]}>{WEEKDAY_NAMES[day]}</Text>
                                <Text style={[typography.caption, { color: colors.textMuted }]}>{FOCUS[focus].label}</Text>
                            </TileRow>
                        </Pressable>
                    );
                })}
            </View>
        </View>
    );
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
                split: draft.split ?? suggestedSplit(draft.daysPerWeek),
                experience: draft.experience,
                goal: draft.goal,
                days_per_week: draft.daysPerWeek,
                session_minutes: draft.sessionMinutes,
                equipment: equipmentValues(draft.equipment),
                excluded_muscles: draft.avoid.flatMap((key) => AREAS[key].values),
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
                    <Text style={[typography.heading, { color: colors.text, fontWeight: '700' }]}>
                        {copy.title}
                        {copy.optional ? (
                            <Text style={[typography.label, { color: colors.textMuted, fontWeight: '500' }]}> (Optional)</Text>
                        ) : null}
                    </Text>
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
                    ) : step === 3 ? (
                        <EquipmentStep draft={draft} errors={errors} onChange={change} />
                    ) : step === 4 ? (
                        <AvoidStep draft={draft} errors={errors} onChange={change} />
                    ) : (
                        <SplitStep draft={draft} errors={errors} onChange={change} />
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
