import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, Text, TextInput, View, type KeyboardTypeOptions } from 'react-native';

import { Button, NUMBER_PAD_DONE, NumberPadDone } from '@/components';
import { FoodSheetScreen } from '@/components/food';
import { LabelScanner } from '@/components/food/LabelScanner';
import { useCreateFood } from '@/hooks/useCreateFood';
import { errorMessage } from '@/lib/errors';
import {
  emptyFoodEntry,
  hasSecondaryValues,
  validateFoodEntry,
  valuesFromLabel,
  type FoodDataTier,
  type FoodEntryErrors,
  type FoodEntryValues,
} from '@/lib/foodEntry';
import { FOOD_NUTRIENT_FIELDS, type FoodNutrientCode } from '@/lib/foodNutrients';
import { countReadValues, parseNutritionLabel } from '@/lib/nutritionLabel';
import { newEntryId, parseMeal } from '@/lib/nutrition';
import { isTextRecognitionAvailable } from '@/lib/textRecognition';
import { useTheme } from '@/theme';

// "Create a food": for when search and the barcode lookup both miss. Opened from food search
// (no results), the barcode scanner (product not found; the code is kept on the food) and
// the pantry sheet. Params:
//   name     pre-fills the name (what was searched or typed)
//   barcode  saved on the food, so scanning it again finds this food
//   meal     passed on to food detail, where the new food is logged
//   then     'pantry': go back to the pantry sheet with the food linked (pantryId keeps the
//            item being edited); otherwise open food detail to log it
//
// Nutrients are typed per serving, as on a label, and saved per 100 g. Blank = unknown.
// "Scan label" (only in builds with the text-recognition module) reads a photo of the label
// on the phone and fills the form; the person checks every value before saving.

type Params = {
  name?: string;
  barcode?: string;
  meal?: string;
  then?: string;
  pantryId?: string;
};

type ScanNote = { kind: 'read'; count: number } | { kind: 'none' };

export default function CreateFoodModal() {
  const params = useLocalSearchParams<Params>();
  const barcode = typeof params.barcode === 'string' && params.barcode ? params.barcode : null;
  const meal = parseMeal(params.meal);
  const forPantry = params.then === 'pantry';
  const { colors, spacing, radii, typography } = useTheme();

  const [values, setValues] = useState<FoodEntryValues>(() =>
    emptyFoodEntry({ name: typeof params.name === 'string' ? params.name : '' }),
  );
  const [showMore, setShowMore] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [dataTier, setDataTier] = useState<FoodDataTier>('manual');
  const [scanOpen, setScanOpen] = useState(false);
  const [scanNote, setScanNote] = useState<ScanNote | null>(null);
  const [foodId] = useState(newEntryId);
  const createFood = useCreateFood();
  const canScan = isTextRecognitionAvailable();

  const validation = validateFoodEntry(values, { id: foodId, barcode, dataTier });
  const errors: FoodEntryErrors = showErrors && !validation.ok ? validation.errors : {};

  const set = (patch: Partial<FoodEntryValues>) => {
    if (createFood.isError) createFood.reset();
    setValues((current) => ({ ...current, ...patch }));
  };
  const setNutrient = (code: FoodNutrientCode, text: string) =>
    set({ nutrients: { ...values.nutrients, [code]: text } });

  const onLabelText = (text: string | null) => {
    setScanOpen(false);
    const label = text ? parseNutritionLabel(text) : null;
    const count = label ? countReadValues(label) : 0;
    if (!label || (count === 0 && label.servingGrams === null)) {
      setScanNote({ kind: 'none' });
      return;
    }
    const next = valuesFromLabel(values, label);
    setValues(next);
    setDataTier('label');
    setShowMore(hasSecondaryValues(next));
    setScanNote({ kind: 'read', count });
  };

  const save = () => {
    setShowErrors(true);
    if (!validation.ok || createFood.isPending) return;
    createFood.mutate(validation.food, {
      onSuccess: (food) => {
        if (forPantry) {
          const pantryId = typeof params.pantryId === 'string' ? params.pantryId : undefined;
          router.dismissTo({
            pathname: '/pantry-item',
            params: pantryId
              ? { id: pantryId, scannedFoodId: food.id }
              : { scannedFoodId: food.id },
          });
          return;
        }
        router.replace({
          pathname: '/food-detail',
          params: {
            id: food.id,
            ...(meal ? { meal } : {}),
            ...(barcode ? { source: 'barcode' } : {}),
          },
        });
      },
    });
  };

  const primary = FOOD_NUTRIENT_FIELDS.filter((field) => field.primary);
  const secondary = FOOD_NUTRIENT_FIELDS.filter((field) => !field.primary);
  const servingG = values.servingGrams.trim() || '…';

  return (
    <FoodSheetScreen
      title="Create a food"
      tint="headerAddFood"
      onBack={() => router.back()}
      subtitle={barcode ? `Barcode ${barcode}` : 'Only you can see foods you make'}
    >
      {canScan ? (
        <Button title="Scan label" variant="soft" onPress={() => setScanOpen(true)} />
      ) : (
        <Text style={[typography.caption, { color: colors.textMuted, textAlign: 'center' }]}>
          Label scanning needs the latest app build. Type the values from the label.
        </Text>
      )}
      {scanNote ? (
        <View
          accessibilityRole="alert"
          style={{
            padding: spacing.md,
            borderRadius: radii.md,
            backgroundColor: scanNote.kind === 'read' ? colors.primarySoft : colors.surfaceMuted,
          }}
        >
          <Text style={[typography.label, { color: colors.text }]}>
            {scanNote.kind === 'read'
              ? `Read ${scanNote.count} ${scanNote.count === 1 ? 'value' : 'values'} from the label. Check each one against the label before saving; blanks are saved as unknown.`
              : 'Couldn’t read a nutrition label in that photo. Try again closer and in good light, or type the values.'}
          </Text>
        </View>
      ) : null}

      <Field
        label="Name"
        value={values.name}
        onChangeText={(name) => set({ name })}
        placeholder="e.g. Protein bar"
        error={errors.name}
        autoCapitalize="sentences"
      />
      <Field
        label="Brand (optional)"
        value={values.brand}
        onChangeText={(brand) => set({ brand })}
        placeholder="e.g. Acme"
        error={errors.brand}
        autoCapitalize="words"
      />

      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Field
            label="Serving size"
            value={values.servingGrams}
            onChangeText={(servingGrams) => set({ servingGrams })}
            placeholder="40"
            unit="g"
            keyboardType="decimal-pad"
            error={errors.servingGrams}
          />
        </View>
        <View style={{ flex: 1.3 }}>
          <Field
            label="Measure (optional)"
            value={values.servingLabel}
            onChangeText={(servingLabel) => set({ servingLabel })}
            placeholder="1 bar"
            error={errors.servingLabel}
          />
        </View>
      </View>

      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
          Per serving ({servingG} g)
        </Text>
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          Leave a value blank if the label doesn’t show it. Blank is saved as unknown, not 0.
        </Text>
      </View>
      {primary.map((field) => (
        <NutrientRow
          key={field.code}
          label={field.label}
          unit={field.unit}
          value={values.nutrients[field.code]}
          onChangeText={(text) => setNutrient(field.code, text)}
          error={errors[field.code]}
        />
      ))}

      <Pressable
        onPress={() => setShowMore((open) => !open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: showMore }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
      >
        <SymbolView
          name={showMore ? 'chevron.down' : 'chevron.right'}
          tintColor={colors.textMuted}
          size={14}
        />
        <Text style={[typography.body, { color: colors.text, fontWeight: '600' }]}>
          More nutrients
        </Text>
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          fiber, sodium, vitamins, minerals
        </Text>
      </Pressable>
      {showMore
        ? secondary.map((field) => (
            <NutrientRow
              key={field.code}
              label={field.label}
              unit={field.unit}
              value={values.nutrients[field.code]}
              onChangeText={(text) => setNutrient(field.code, text)}
              error={errors[field.code]}
            />
          ))
        : null}

      {errors.form ? <ErrorText>{errors.form}</ErrorText> : null}
      {showErrors && !validation.ok && !errors.form ? (
        <ErrorText>Check the fields marked above.</ErrorText>
      ) : null}
      {createFood.isError ? (
        <ErrorText>{errorMessage(createFood.error, 'That food could not be saved.')}</ErrorText>
      ) : null}
      <Button variant="soft"
        title={
          createFood.isPending ? 'Saving…' : forPantry ? 'Save and add to pantry' : 'Save and log'
        }
        disabled={createFood.isPending}
        onPress={save}
      />
      <LabelScanner visible={scanOpen} onClose={() => setScanOpen(false)} onRead={onLabelText} />
      {/* the root Done bar doesn't reach into modals, so this sheet mounts its own */}
      <NumberPadDone />
    </FoodSheetScreen>
  );
}

function ErrorText({ children }: { children: string }) {
  const { colors, typography } = useTheme();
  return (
    <Text accessibilityRole="alert" style={[typography.caption, { color: colors.danger }]}>
      {children}
    </Text>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  unit,
  keyboardType,
  autoCapitalize = 'none',
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  error?: string;
  unit?: string;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: 'none' | 'sentences' | 'words';
}) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={[typography.label, { color: colors.text, fontWeight: '600' }]}>{label}</Text>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          borderWidth: 1,
          borderColor: error ? colors.danger : colors.cardBorder,
          borderRadius: radii.lg,
          backgroundColor: colors.surface,
          paddingHorizontal: spacing.lg,
        }}
      >
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          keyboardType={keyboardType}
          inputAccessoryViewID={keyboardType ? NUMBER_PAD_DONE : undefined}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          style={[typography.body, { flex: 1, color: colors.text, paddingVertical: spacing.md }]}
        />
        {unit ? <Text style={[typography.body, { color: colors.textMuted }]}>{unit}</Text> : null}
      </View>
      {error ? <ErrorText>{error}</ErrorText> : null}
    </View>
  );
}

function NutrientRow({
  label,
  unit,
  value,
  onChangeText,
  error,
}: {
  label: string;
  unit: string;
  value: string;
  onChangeText: (text: string) => void;
  error?: string;
}) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Text style={[typography.body, { flex: 1, color: colors.text }]}>{label}</Text>
        <View
          style={{
            width: 132,
            flexDirection: 'row',
            alignItems: 'center',
            borderWidth: 1,
            borderColor: error ? colors.danger : colors.cardBorder,
            borderRadius: radii.lg,
            paddingHorizontal: spacing.md,
          }}
        >
          <TextInput
            accessibilityLabel={`${label} per serving, ${unit}`}
            value={value}
            onChangeText={onChangeText}
            placeholder="—"
            placeholderTextColor={colors.textMuted}
            keyboardType="decimal-pad"
            inputAccessoryViewID={NUMBER_PAD_DONE}
            style={[
              typography.body,
              {
                flex: 1,
                color: colors.text,
                paddingVertical: spacing.sm,
                textAlign: 'right',
                fontVariant: ['tabular-nums'],
              },
            ]}
          />
          <Text
            style={[
              typography.caption,
              { color: colors.textMuted, marginLeft: spacing.xs, width: 30 },
            ]}
          >
            {unit}
          </Text>
        </View>
      </View>
      {error ? <ErrorText>{error}</ErrorText> : null}
    </View>
  );
}
