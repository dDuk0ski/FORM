import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { Button, Card } from '@/components';
import { NUMBER_PAD_DONE } from '@/components/NumberPadDone';
import { useLogFood } from '@/hooks/useFoodLog';
import { useAddPantryItem, usePantry } from '@/hooks/usePantry';
import { nowUtcIso, todayLocal } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import {
  buildServingLog,
  defaultMeal,
  defaultServing,
  formatGrams,
  newEntryId,
} from '@/lib/nutrition';
import { formatAmount } from '@/lib/pantry';
import {
  foodToPantryInput,
  isInPantry,
  parsePantryGrams,
  restOfPackage,
} from '@/lib/pantryScan';
import { useTheme } from '@/theme';
import type { Food, MealType } from '@/types/food';

import { FoodLogForm } from './FoodLogForm';
import { MealPicker } from './MealPicker';

type Mode = 'log' | 'pantry' | 'split';

/**
 * What to do with a scanned food: log a portion (the usual form), put the package in the
 * pantry, or log one serving and put the rest away. When the pantry already holds this food,
 * only the log form shows: logging takes it out of the pantry as it always does.
 */
export function ScanOutcome({ food, initialMeal }: { food: Food; initialMeal?: MealType }) {
  const { colors, spacing, typography } = useTheme();
  const pantry = usePantry();
  const [mode, setMode] = useState<Mode>('log');
  // Decided once, from the pantry as it was when the scan opened: saving from this screen
  // puts the food in the pantry, and the success message must not turn into the log form.
  const [inPantry, setInPantry] = useState<boolean | null>(null);
  if (inPantry === null && pantry.data) {
    setInPantry(isInPantry(pantry.data, food.id));
  }

  if (inPantry) {
    return (
      <View style={{ gap: spacing.md }}>
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          It’s in your pantry, so logging takes it from there.
        </Text>
        <FoodLogForm food={food} source="barcode" initialMeal={initialMeal} />
      </View>
    );
  }

  const choices: { value: Mode; title: string }[] = [
    { value: 'log', title: 'Log a portion' },
    { value: 'pantry', title: 'Add to pantry' },
    { value: 'split', title: 'Log 1 serving, put the rest away' },
  ];

  return (
    <View style={{ gap: spacing.xl }}>
      <View accessibilityRole="radiogroup" accessibilityLabel="What to do with this food" style={{ gap: spacing.sm }}>
        {choices.map((choice) => (
          <Choice
            key={choice.value}
            title={choice.title}
            selected={mode === choice.value}
            onPress={() => setMode(choice.value)}
          />
        ))}
      </View>
      {mode === 'log' ? (
        <FoodLogForm food={food} source="barcode" initialMeal={initialMeal} />
      ) : (
        <PantryForm key={mode} food={food} logServing={mode === 'split'} initialMeal={initialMeal} />
      )}
    </View>
  );
}

function Choice({ title, selected, onPress }: { title: string; selected: boolean; onPress: () => void }) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.lg,
        borderRadius: radii.md,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? colors.text : colors.cardBorder,
        backgroundColor: colors.surface,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <View
        style={{
          width: 18,
          height: 18,
          borderRadius: 9,
          borderWidth: 2,
          borderColor: selected ? colors.text : colors.textMuted,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {selected ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.text }} /> : null}
      </View>
      <Text style={[typography.body, { flex: 1, color: colors.text, fontWeight: selected ? '600' : '400' }]}>
        {title}
      </Text>
    </Pressable>
  );
}

/**
 * Put the package (or what is left of it after one serving) in the pantry. With
 * `logServing`, one serving is logged first and the pantry gets the rest; a failed pantry
 * save after a good log retries only the pantry part.
 */
function PantryForm({
  food,
  logServing,
  initialMeal,
}: {
  food: Food;
  logServing: boolean;
  initialMeal?: MealType;
}) {
  const { colors, spacing, radii, typography } = useTheme();
  const logFood = useLogFood();
  const addPantry = useAddPantryItem();
  const [meal, setMeal] = useState<MealType>(() => initialMeal ?? defaultMeal());
  const [entryId] = useState(newEntryId);
  const serving = defaultServing(food);
  const suggested = logServing ? restOfPackage(food.package_g, serving.grams) : (food.package_g ?? null);
  const [gramsText, setGramsText] = useState(suggested ? formatGrams(suggested) : '');
  const grams = parsePantryGrams(gramsText);
  const wholePackage = logServing && suggested === 0;

  const busy = logFood.isPending || addPantry.isPending;
  const logged = logFood.isSuccess;

  const save = async () => {
    if (grams === null || busy) return;
    try {
      if (logServing && !logged) {
        await logFood.mutateAsync(
          buildServingLog({ id: entryId, food, serving, quantity: 1, loggedAt: nowUtcIso(), meal, source: 'barcode' }),
        );
      }
      await addPantry.mutateAsync(foodToPantryInput(food, grams, todayLocal()));
    } catch {
      // the error is on the mutation and shown below
    }
  };

  if (addPantry.isSuccess) {
    return (
      <View accessibilityLiveRegion="polite">
        <Card variant="soft">
          <Text accessibilityRole="header" style={[typography.heading, { color: colors.success }]}>
            {logServing ? 'Logged and put away' : 'Added to your pantry'}
          </Text>
          <Text style={[typography.body, { color: colors.text }]}>{food.name}</Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            {logServing ? `${serving.label} logged, ` : ''}
            {formatAmount(addPantry.data.quantity, addPantry.data.unit)} in the pantry
          </Text>
        </Card>
      </View>
    );
  }

  const error = addPantry.isError ? addPantry.error : logFood.isError ? logFood.error : null;
  const label = logServing
    ? food.package_g
      ? 'Left in the package (g)'
      : 'How much is left? (g)'
    : food.package_g
      ? 'Amount (g)'
      : 'How much is in the package? (g)';

  return (
    <View style={{ gap: spacing.lg }}>
      {logServing ? (
        <>
          <MealPicker selected={meal} onSelect={setMeal} />
          <Text style={[typography.body, { color: colors.text }]}>
            Logs {serving.label}
            {food.package_g ? ` from a ${formatGrams(food.package_g)} g package.` : '.'}
          </Text>
        </>
      ) : food.package_g ? (
        <Text style={[typography.body, { color: colors.text }]}>
          One package is {formatGrams(food.package_g)} g.
        </Text>
      ) : null}

      {wholePackage ? (
        <Text style={[typography.body, { color: colors.textMuted }]}>
          One serving is the whole package, so there’s nothing to put away. Use “Log a portion”.
        </Text>
      ) : (
        <View style={{ gap: spacing.xs }}>
          <Text style={[typography.label, { color: colors.textMuted }]}>{label}</Text>
          <TextInput
            value={gramsText}
            onChangeText={setGramsText}
            keyboardType="decimal-pad"
            inputAccessoryViewID={NUMBER_PAD_DONE}
            accessibilityLabel={label}
            placeholder="e.g. 400"
            placeholderTextColor={colors.textMuted}
            editable={!busy}
            style={[
              typography.body,
              {
                color: colors.text,
                paddingVertical: spacing.md,
                paddingHorizontal: spacing.lg,
                borderRadius: radii.md,
                borderWidth: 1,
                borderColor: gramsText !== '' && grams === null ? colors.danger : colors.cardBorder,
              },
            ]}
          />
          {gramsText !== '' && grams === null ? (
            <Text accessibilityRole="alert" style={[typography.caption, { color: colors.danger }]}>
              Enter grams between 1 and 9999.
            </Text>
          ) : null}
        </View>
      )}

      {logged && !addPantry.isSuccess ? (
        <Text style={[typography.caption, { color: colors.success }]}>{serving.label} logged.</Text>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={[typography.body, { color: colors.danger }]}>
          {errorMessage(error, logged ? 'Could not add it to the pantry.' : 'Could not save this.')}
        </Text>
      ) : null}

      <Button
        title={
          busy
            ? 'Saving…'
            : error
              ? 'Try again'
              : logServing && !logged
                ? 'Log and put the rest away'
                : 'Add to pantry'
        }
        onPress={() => void save()}
        disabled={grams === null || busy || wholePackage}
        variant="soft"
      />
    </View>
  );
}
