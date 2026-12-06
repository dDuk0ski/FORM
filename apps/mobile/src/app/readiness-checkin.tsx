import { router } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useState } from 'react';
import { Keyboard, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, SegmentedPill, type PillOption, NUMBER_PAD_DONE } from '@/components';
import { useSaveCheckin, useTodayCheckin } from '@/hooks/useReadiness';
import { useTheme } from '@/theme';
import type { ReadinessCheckin } from '@/types/readiness';

const SLEEP_STEP = 0.5;
const SLEEP_MAX = 14;
const DEFAULT_SLEEP = '7';
const SLEEP_TEXT = { fontSize: 44, lineHeight: 52, fontWeight: '700', fontVariant: ['tabular-nums'], textAlign: 'center', minWidth: 60 } as const;
const SCALE: PillOption<string>[] = ['1', '2', '3', '4', '5'].map((n) => ({ value: n, label: n }));

type Form = { sleep: string; soreness: string | null; stress: string | null };
type FormErrors = Partial<Record<keyof Form, string>>;

function validate(form: Form): FormErrors {
    const errors: FormErrors = {};
    const sleep = parseSleep(form.sleep);
    if (sleep === null || sleep > SLEEP_MAX) errors.sleep = `Enter hours between 0 and ${SLEEP_MAX}`;
    if (!form.soreness) errors.soreness = 'Pick how sore you are';
    if (!form.stress) errors.stress = 'Pick how stressed you are';
    return errors;
}

function parseSleep(text: string): number | null {
    const trimmed = text.trim();
    if (!/^\d+(\.\d*)?$|^\.\d+$/.test(trimmed)) return null;
    return Number(trimmed);
}

function formFrom(checkin: ReadinessCheckin | null | undefined): Form {
    if (!checkin) return { sleep: DEFAULT_SLEEP, soreness: null, stress: null };
    return { sleep: String(checkin.sleep_h), soreness: String(checkin.soreness), stress: String(checkin.stress) };
}

function RoundButton({ icon, label, onPress, disabled }: { icon: SFSymbol; label: string; onPress: () => void; disabled: boolean }) {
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
                width: 48,
                height: 48,
                borderRadius: radii.pill,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.surfaceMuted,
                opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
            })}
        >
            <SymbolView name={icon} tintColor={colors.text} size={20} weight="bold" />
        </Pressable>
    );
}

// 1 to 5 pills with words under each end
function Scale({ label, low, high, value, onChange, error }: {
    label: string;
    low: string;
    high: string;
    value: string | null;
    onChange: (value: string) => void;
    error?: string;
}) {
    const { colors, spacing, typography } = useTheme();
    return (
        <View style={{ gap: spacing.xs }}>
            <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>{label}</Text>
            <SegmentedPill options={SCALE} selected={value} onSelect={onChange} accessibilityLabel={`${label}, 1 is ${low}, 5 is ${high}`} height={40} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={[typography.caption, { color: colors.textMuted }]}>{low}</Text>
                <Text style={[typography.caption, { color: colors.textMuted }]}>{high}</Text>
            </View>
            {error ? <Text accessibilityRole="alert" style={[typography.caption, { color: colors.danger }]}>{error}</Text> : null}
        </View>
    );
}

function CheckinForm({ initial }: { initial: Form }) {
    const { colors, spacing, typography } = useTheme();
    const insets = useSafeAreaInsets();
    const save = useSaveCheckin();
    const [form, setForm] = useState(initial);
    const [submitted, setSubmitted] = useState(false);
    const errors = submitted ? validate(form) : {};

    const sleep = parseSleep(form.sleep);

    const bumpSleep = (delta: number) =>
        setForm((f) => {
            const current = parseSleep(f.sleep) ?? Number(DEFAULT_SLEEP);
            const next = Math.min(SLEEP_MAX, Math.max(0, Math.round((current + delta) / SLEEP_STEP) * SLEEP_STEP));
            return { ...f, sleep: String(next) };
        });

    const submit = () => {
        Keyboard.dismiss();
        setSubmitted(true);
        if (Object.keys(validate(form)).length > 0 || sleep === null || !form.soreness || !form.stress) return;
        save.mutate(
            { sleep_h: sleep, soreness: Number(form.soreness), stress: Number(form.stress) },
            { onSuccess: () => router.back() },
        );
    };

    return (
        // tapping outside the sleep field closes the keyboard
        <Pressable onPress={Keyboard.dismiss} accessible={false}>
            <View style={{ width: '90%', alignSelf: 'center', paddingTop: spacing.xl, paddingBottom: Math.max(insets.bottom, spacing.lg), gap: spacing.lg }}>
                <View style={{ gap: spacing.xs }}>
                    <Text accessibilityRole="header" style={[typography.heading, { color: colors.text, fontWeight: '700' }]}>
                        How are you feeling?
                    </Text>
                    <Text style={[typography.caption, { color: colors.textSecondary }]}>
                        Your sleep, soreness, and stress help tune today’s workout suggestions.
                    </Text>
                </View>

                <View style={{ gap: spacing.xs }}>
                    <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>Sleep last night</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <RoundButton icon="minus" label="Less sleep" onPress={() => bumpSleep(-SLEEP_STEP)} disabled={sleep !== null && sleep <= 0} />
                        <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                            <View>
                                <Text style={[SLEEP_TEXT, { opacity: 0 }]}>{form.sleep || '0'}</Text>
                                <TextInput
                                    value={form.sleep}
                                    onChangeText={(text) => setForm((f) => ({ ...f, sleep: text }))}
                                    keyboardType="decimal-pad"
                                    inputAccessoryViewID={NUMBER_PAD_DONE}
                                    selectTextOnFocus
                                    maxLength={4}
                                    accessibilityLabel="Hours of sleep last night"
                                    style={[SLEEP_TEXT, { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, padding: 0, color: colors.text }]}
                                />
                            </View>
                            <Text style={[typography.lead, { color: colors.textMuted }]}>h</Text>
                        </View>
                        <RoundButton icon="plus" label="More sleep" onPress={() => bumpSleep(SLEEP_STEP)} disabled={sleep !== null && sleep >= SLEEP_MAX} />
                    </View>
                    {errors.sleep ? <Text style={[typography.caption, { color: colors.danger }]}>{errors.sleep}</Text> : null}
                </View>

                <Scale
                    label="Soreness"
                    low="None"
                    high="Very sore"
                    value={form.soreness}
                    onChange={(soreness) => setForm((f) => ({ ...f, soreness }))}
                    error={errors.soreness}
                />
                <Scale
                    label="Stress"
                    low="Calm"
                    high="Very stressed"
                    value={form.stress}
                    onChange={(stress) => setForm((f) => ({ ...f, stress }))}
                    error={errors.stress}
                />

                <View style={{ gap: spacing.sm }}>
                    {save.isError ? (
                        <Text accessibilityRole="alert" style={[typography.caption, { color: colors.danger, textAlign: 'center' }]}>
                            {save.error.message}
                        </Text>
                    ) : null}
                    <Button title="Save" variant="soft" onPress={submit} disabled={save.isPending} />
                </View>
            </View>
        </Pressable>
    );
}

// daily check-in sheet, opens filled in if they already checked in today
export default function ReadinessCheckinSheet() {
    const checkin = useTodayCheckin();
    if (checkin.isPending) return null;
    return <CheckinForm initial={formFrom(checkin.data)} />;
}
