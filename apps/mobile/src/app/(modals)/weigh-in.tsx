import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { BodyMetricsError } from '@/api/bodyMetrics';
import { Button, ErrorState, LoadingState } from '@/components';
import { BodyDataSourceNotice, MeasurementField, WeighInHistory } from '@/components/body';
import { FoodSheetScreen } from '@/components/food';
import { useBodyMetrics, useSaveWeighIn, useUnits } from '@/hooks/useBodyMetrics';
import { todayLocal } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import {
  parseDecimal,
  readWaistInput,
  readWeightInput,
  waistInputText,
  waistUnitLabel,
  weightInUnits,
  weightInputText,
  weightUnitLabel,
} from '@/lib/units';
import { useTheme } from '@/theme';

const SPOKEN_UNIT = { lb: 'pounds', kg: 'kilograms', in: 'inches', cm: 'centimeters' } as const;
const STEPS = [-1, -0.1, 0.1, 1] as const;

/** Only our own errors carry a message written for people; anything else gets `fallback`. */
function safeMessage(error: unknown, fallback: string): string {
  return errorMessage(error instanceof BodyMetricsError ? error : null, fallback);
}

// Log today's weight (and optionally waist). Opened from Profile with router.push('/weigh-in').
// One weigh-in per local day: saving again replaces today's. Values are typed in the
// person's units and stored in kg / cm (src/lib/units.ts).
export default function WeighInModal() {
  const { colors, spacing, radii, typography } = useTheme();
  const units = useUnits();
  const metrics = useBodyMetrics();
  const save = useSaveWeighIn();

  // null = not edited yet, so the box shows today's saved value (if any).
  const [weightDraft, setWeightDraft] = useState<string | null>(null);
  const [waistDraft, setWaistDraft] = useState<string | null>(null);
  const [weightError, setWeightError] = useState<string | null>(null);
  const [waistError, setWaistError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  const today = todayLocal();
  const entries = metrics.data ?? [];
  const todays = entries.find((entry) => entry.date === today) ?? null;
  const unitSystem = units.data;

  const weightText =
    weightDraft ?? (todays && unitSystem ? weightInputText(todays.weightKg, unitSystem) : '');
  const waistText =
    waistDraft ??
    (todays?.waistCm != null && unitSystem ? waistInputText(todays.waistCm, unitSystem) : '');

  const clearFeedback = () => {
    setConfirmation(null);
    if (save.isError) {
      save.reset();
    }
  };

  const onWeightChange = (text: string) => {
    setWeightDraft(text);
    setWeightError(null);
    clearFeedback();
  };

  const onWaistChange = (text: string) => {
    setWaistDraft(text);
    setWaistError(null);
    clearFeedback();
  };

  const stepBase =
    parseDecimal(weightText) ??
    (entries[0] && unitSystem ? weightInUnits(entries[0].weightKg, unitSystem) : null);

  const onStep = (step: number) => {
    if (stepBase === null) {
      return;
    }
    const next = Math.max(0, Math.round((stepBase + step) * 10) / 10);
    onWeightChange(next.toFixed(1));
  };

  const onSave = () => {
    if (!unitSystem || save.isPending) {
      return;
    }
    const weight = readWeightInput(weightText, unitSystem);
    const waist = readWaistInput(waistText, unitSystem);
    setWeightError(weight.ok ? null : weight.error);
    setWaistError(waist.ok ? null : waist.error);
    if (!weight.ok || !waist.ok) {
      return;
    }
    const replacing = todays !== null;
    setConfirmation(null);
    save.mutate(
      { weightKg: weight.kg, waistCm: waist.cm, date: today },
      {
        onSuccess: () => {
          setConfirmation(replacing ? "Updated today's weigh-in" : 'Saved');
          // Show what was stored from now on (e.g. "72,5" becomes "72.5").
          setWeightDraft(null);
          setWaistDraft(null);
        },
      },
    );
  };

  let form;
  if (units.isPending) {
    form = <LoadingState />;
  } else if (units.isError || !unitSystem) {
    form = (
      <ErrorState
        message={safeMessage(units.error, 'Your units could not be loaded.')}
        onRetry={() => void units.refetch()}
      />
    );
  } else {
    const weightUnit = weightUnitLabel(unitSystem);
    const waistUnit = waistUnitLabel(unitSystem);
    form = (
      <View style={{ gap: spacing.lg }}>
        <MeasurementField
          large
          label={`Weight (${weightUnit})`}
          accessibilityLabel={`Weight in ${SPOKEN_UNIT[weightUnit]}`}
          unit={weightUnit}
          value={weightText}
          onChangeText={onWeightChange}
          error={weightError}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.sm }}>
          {STEPS.map((step) => {
            const label = `${step > 0 ? '+' : ''}${step}`;
            const disabled = stepBase === null;
            return (
              <Pressable
                key={step}
                accessibilityRole="button"
                accessibilityLabel={`${step > 0 ? 'Add' : 'Subtract'} ${Math.abs(step)} ${weightUnit}`}
                accessibilityState={{ disabled }}
                disabled={disabled}
                onPress={() => onStep(step)}
                style={({ pressed }) => ({
                  minWidth: 56,
                  minHeight: 44,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: spacing.md,
                  borderRadius: radii.pill,
                  borderWidth: 1,
                  borderColor: colors.chipBorder,
                  backgroundColor: colors.surface,
                  opacity: disabled ? 0.4 : pressed ? 0.8 : 1,
                })}
              >
                <Text style={[typography.label, { color: colors.text }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        <MeasurementField
          label={`Waist (${waistUnit}, optional)`}
          accessibilityLabel={`Waist in ${SPOKEN_UNIT[waistUnit]}, optional`}
          unit={waistUnit}
          value={waistText}
          onChangeText={onWaistChange}
          error={waistError}
        />
        <Button
          title={save.isPending ? 'Saving…' : 'Save'}
          accessibilityLabel="Save weigh-in"
          variant="soft"
          disabled={save.isPending}
          onPress={onSave}
        />
        {save.isError ? (
          <Text
            accessibilityRole="alert"
            style={[typography.body, { color: colors.danger, textAlign: 'center' }]}
          >
            {safeMessage(save.error, 'Your weigh-in could not be saved.')}
          </Text>
        ) : null}
        {confirmation ? (
          <Text
            accessibilityLiveRegion="polite"
            style={[typography.body, { color: colors.text, textAlign: 'center' }]}
          >
            {confirmation}
          </Text>
        ) : null}
      </View>
    );
  }

  let history;
  if (metrics.isPending || units.isPending) {
    history = <LoadingState label="Loading weigh-ins…" />;
  } else if (metrics.isError) {
    history = (
      <ErrorState
        message={safeMessage(metrics.error, 'Your weigh-ins could not be loaded.')}
        onRetry={() => void metrics.refetch()}
      />
    );
  } else if (unitSystem) {
    history = <WeighInHistory entries={entries} units={unitSystem} />;
  } else {
    history = null;
  }

  return (
    <FoodSheetScreen
      title="Weigh-in"
      tint="headerLogFood"
      onBack={() => router.back()}
      backLabel="Close"
    >
      <BodyDataSourceNotice />
      {form}
      <View style={{ gap: spacing.md }}>
        <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
          Recent weigh-ins
        </Text>
        {history}
      </View>
    </FoodSheetScreen>
  );
}
