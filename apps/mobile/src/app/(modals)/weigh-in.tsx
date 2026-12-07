import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { BodyMetricsError } from '@/api/bodyMetrics';
import { Button, ErrorState, LoadingState } from '@/components';
import {
  BodyDataSourceNotice,
  MeasurementField,
  PreviousWeighInRow,
  SheetHandle,
  WeighInHistory,
  WeightBox,
  WeightSteps,
} from '@/components/body';
import { FoodSheetScreen } from '@/components/food';
import { useBodyMetrics, useSaveWeighIn, useUnits } from '@/hooks/useBodyMetrics';
import { useSetup } from '@/hooks/useSetup';
import { todayLocal } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import {
  lbToKg,
  parseDecimal,
  readWaistInput,
  readWeightInput,
  waistInputText,
  waistUnitLabel,
  weightUnitLabel,
} from '@/lib/units';
import { previousWeighIn, startWeight, stepWeight } from '@/lib/weighIn';
import { useTheme } from '@/theme';

const SPOKEN_UNIT = { lb: 'pounds', kg: 'kilograms', in: 'inches', cm: 'centimeters' } as const;

/** Only our own errors carry a message written for people; anything else gets `fallback`. */
function safeMessage(error: unknown, fallback: string): string {
  return errorMessage(error instanceof BodyMetricsError ? error : null, fallback);
}

// Log today's weight (and optionally waist). Opened from Profile with router.push('/weigh-in').
// Laid out after the "Weigh in" frame on the shared food sheet: tinted header with the round
// back button, then a white sheet with a handle, the weight box, step buttons, the previous
// weigh-in and "Log weight". The frame's rotary dial is not built.
// One weigh-in per local day: saving again replaces today's. Values are typed in the
// person's units and stored in kg / cm (src/lib/units.ts).
export default function WeighInModal() {
  const { colors, spacing, typography } = useTheme();
  const units = useUnits();
  const metrics = useBodyMetrics();
  const setup = useSetup();
  const save = useSaveWeighIn();

  // null = not edited yet, so the box shows the start value (see startWeight).
  const [weightDraft, setWeightDraft] = useState<string | null>(null);
  const [waistDraft, setWaistDraft] = useState<string | null>(null);
  const [weightError, setWeightError] = useState<string | null>(null);
  const [waistError, setWaistError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [waistOpen, setWaistOpen] = useState(false);

  const today = todayLocal();
  const entries = metrics.data ?? [];
  const todays = entries.find((entry) => entry.date === today) ?? null;
  const unitSystem = units.data;
  // Nothing until the list has loaded; then null when there is no earlier weigh-in.
  const previous = previousWeighIn(entries, today);

  // Today's saved weight, else the latest weigh-in, else a placeholder that is only grey
  // hint text: the box stays empty, so it is never saved until the person types or steps.
  const setupLb = setup.data?.bodyStats?.weight;
  const start = unitSystem
    ? startWeight(entries, today, unitSystem, setupLb ? lbToKg(setupLb) : null)
    : null;
  const weightText =
    weightDraft ?? (start && start.source !== 'placeholder' ? start.value.toFixed(1) : '');
  const waistText =
    waistDraft ??
    (todays?.waistCm != null && unitSystem ? waistInputText(todays.waistCm, unitSystem) : '');

  // Waist is optional, so it sits behind "Add waist" unless today already has one or the
  // person has started typing it.
  const showWaist = waistOpen || todays?.waistCm != null || (waistDraft ?? '') !== '';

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

  // The buttons step from what is in the box, or from the start value while it is empty or
  // not a number, so typing and tapping always agree.
  const stepBase = parseDecimal(weightText) ?? start?.value ?? null;

  const onStep = (step: number) => {
    if (stepBase === null) {
      return;
    }
    onWeightChange(stepWeight(stepBase, step).toFixed(1));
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
        <View style={{ gap: spacing.lg }}>
          <WeightBox
            accessibilityLabel={`Weight in ${SPOKEN_UNIT[weightUnit]}`}
            unit={weightUnit}
            value={weightText}
            onChangeText={onWeightChange}
            placeholder={start ? start.value.toFixed(1) : ''}
            error={weightError}
          />
          {start?.source === 'placeholder' && weightText === '' ? (
            <Text
              testID="weight-placeholder-hint"
              style={[typography.caption, { color: colors.textMuted, textAlign: 'center' }]}
            >
              {`No weigh-ins yet. ${start.value.toFixed(1)} ${weightUnit} is only a starting point: type your weight or use the buttons.`}
            </Text>
          ) : null}
          <WeightSteps unit={weightUnit} onStep={onStep} />
        </View>
        {previous ? (
          <PreviousWeighInRow
            previous={previous}
            units={unitSystem}
            current={parseDecimal(weightText)}
          />
        ) : null}
        {showWaist ? (
          <MeasurementField
            label={`Waist (${waistUnit}, optional)`}
            accessibilityLabel={`Waist in ${SPOKEN_UNIT[waistUnit]}, optional`}
            unit={waistUnit}
            value={waistText}
            onChangeText={onWaistChange}
            error={waistError}
          />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add waist"
            accessibilityHint="Shows an optional waist measurement box"
            onPress={() => setWaistOpen(true)}
            style={({ pressed }) => ({
              alignSelf: 'center',
              minHeight: 44,
              justifyContent: 'center',
              paddingHorizontal: spacing.lg,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Text style={[typography.label, { color: colors.link }]}>+ Add waist</Text>
          </Pressable>
        )}
        <Button
          title={save.isPending ? 'Saving…' : 'Log weight'}
          accessibilityLabel="Log weight"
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
      <SheetHandle />
      <BodyDataSourceNotice />
      {form}
      <View style={{ gap: spacing.md }}>
        <Text accessibilityRole="header" style={[typography.sectionTitle, { color: colors.text }]}>
          Recent weigh-ins
        </Text>
        {history}
      </View>
    </FoodSheetScreen>
  );
}
