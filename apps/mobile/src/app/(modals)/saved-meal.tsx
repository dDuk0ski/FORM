import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';

import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  NUMBER_PAD_DONE,
  NumberPadDone,
  OptionPills,
  type PillOption,
} from '@/components';
import {
  FoodSearchField,
  FoodSheetScreen,
  MEAL_ROW_LABELS,
  SearchResults,
} from '@/components/food';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useDailyNutrition } from '@/hooks/useFoodLog';
import { useArchiveSavedMeal, useSaveSavedMeal, useSavedMeals } from '@/hooks/useSavedMeals';
import { todayLocal } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { normalizeQuery } from '@/lib/foodSearch';
import {
  defaultServing,
  formatNutrientTotal,
  newEntryId,
  parseMeal,
  scaleMacros,
} from '@/lib/nutrition';
import {
  draftFromEntries,
  draftFromSavedMeal,
  draftTotals,
  suggestedName,
  validateSavedMeal,
  type SavedMealDraftItem,
  type SavedMealErrors,
} from '@/lib/savedMeals';
import { useTheme } from '@/theme';
import { MEAL_TYPES, type Food, type MealType } from '@/types/food';
import type { SavedMeal } from '@/types/savedMeal';

// Build or edit a saved meal: a name, the meal it is usually eaten at, and foods with grams.
//   /saved-meal                  a new one, foods picked here
//   /saved-meal?fromMeal=lunch   a new one from what is logged at that meal today
//   /saved-meal?id=…             edit (rename, change foods and grams, default meal) or archive
// A saved meal is a logging shortcut, not a recipe: no steps, no servings.

type MealChoice = MealType | 'any';

const MEAL_OPTIONS: PillOption<MealChoice>[] = [
  { value: 'any', label: 'Any time' },
  ...MEAL_TYPES.map((meal) => ({ value: meal, label: MEAL_ROW_LABELS[meal] })),
];

export default function SavedMealModal() {
  const params = useLocalSearchParams<{ id?: string; fromMeal?: string }>();
  const editId = typeof params.id === 'string' && params.id ? params.id : null;
  const fromMeal = parseMeal(params.fromMeal);
  const saved = useSavedMeals();
  const log = useDailyNutrition(todayLocal());

  const title = editId ? 'Edit saved meal' : 'New saved meal';
  let content;
  if (editId) {
    const meal = saved.data?.find((item) => item.id === editId);
    if (meal) content = <SavedMealForm key={meal.id} existing={meal} />;
    else if (saved.isLoading) content = <LoadingState label="Loading…" />;
    else if (saved.isError)
      content = (
        <ErrorState
          title="Couldn’t load this meal"
          message={errorMessage(saved.error, 'Go back and try again.')}
          onRetry={() => void saved.refetch()}
        />
      );
    else content = <EmptyState title="Meal not found" message="It may have been archived." />;
  } else if (fromMeal) {
    content = log.isLoading ? (
      <LoadingState label="Loading today’s log…" />
    ) : (
      <SavedMealForm
        initialName={suggestedName(fromMeal)}
        initialMeal={fromMeal}
        initialItems={draftFromEntries(log.entries, fromMeal)}
      />
    );
  } else {
    content = <SavedMealForm />;
  }

  return (
    <FoodSheetScreen
      title={title}
      tint="headerAddFood"
      onBack={() => router.back()}
      subtitle="Log these foods together in one tap"
    >
      {content}
      {/* the root Done bar doesn't reach into modals, so this sheet mounts its own */}
      <NumberPadDone />
    </FoodSheetScreen>
  );
}

function SavedMealForm({
  existing,
  initialName = '',
  initialMeal,
  initialItems = [],
}: {
  existing?: SavedMeal;
  initialName?: string;
  initialMeal?: MealType;
  initialItems?: SavedMealDraftItem[];
}) {
  const { colors, spacing, radii, typography } = useTheme();
  const [id] = useState(() => existing?.id ?? newEntryId());
  const [name, setName] = useState(existing?.name ?? initialName);
  const [meal, setMeal] = useState<MealChoice>(
    existing ? (existing.meal ?? 'any') : (initialMeal ?? 'any'),
  );
  const [items, setItems] = useState<SavedMealDraftItem[]>(() =>
    existing ? draftFromSavedMeal(existing) : initialItems,
  );
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 250);
  const [showErrors, setShowErrors] = useState(false);
  const save = useSaveSavedMeal();
  const archive = useArchiveSavedMeal();

  const validation = validateSavedMeal({ id, name, meal: meal === 'any' ? null : meal, items });
  const errors: SavedMealErrors = showErrors && !validation.ok ? validation.errors : {};
  const totals = draftTotals(items);
  const hasQuery = normalizeQuery(query).length > 0 && normalizeQuery(debouncedQuery).length > 0;

  const addFood = (food: Food) => {
    const serving = defaultServing(food);
    setItems((current) => [
      ...current,
      {
        key: newEntryId(),
        food_id: food.id,
        food_name: food.name,
        grams: String(serving.grams),
        macros_per_100g: food.macros_per_100g,
      },
    ]);
    setQuery('');
  };

  const setGrams = (key: string, grams: string) =>
    setItems((current) => current.map((item) => (item.key === key ? { ...item, grams } : item)));
  const remove = (key: string) => setItems((current) => current.filter((item) => item.key !== key));

  const onSave = () => {
    setShowErrors(true);
    if (!validation.ok || save.isPending) return;
    save.mutate(validation.input, { onSuccess: () => router.back() });
  };

  const onArchive = () => {
    if (!existing) return;
    Alert.alert(
      `Archive “${existing.name}”?`,
      'It leaves your saved meals. Meals you already logged stay in your log.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive',
          style: 'destructive',
          onPress: () => archive.mutate(existing.id, { onSuccess: () => router.back() }),
        },
      ],
    );
  };

  return (
    <>
      <View style={{ gap: spacing.xs }}>
        <Text style={[typography.label, { color: colors.text, fontWeight: '600' }]}>Name</Text>
        <TextInput
          accessibilityLabel="Saved meal name"
          value={name}
          onChangeText={setName}
          placeholder="e.g. Usual breakfast"
          placeholderTextColor={colors.textMuted}
          style={[
            typography.body,
            {
              color: colors.text,
              borderWidth: 1,
              borderColor: errors.name ? colors.danger : colors.cardBorder,
              borderRadius: radii.lg,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.md,
            },
          ]}
        />
        {errors.name ? <ErrorText>{errors.name}</ErrorText> : null}
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text style={[typography.label, { color: colors.text, fontWeight: '600' }]}>
          Usually eaten at
        </Text>
        <OptionPills
          options={MEAL_OPTIONS}
          selected={meal}
          onSelect={setMeal}
          accessibilityLabel="Usually eaten at"
        />
      </View>

      <View style={{ gap: spacing.sm }}>
        <View
          style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}
        >
          <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
            Foods
          </Text>
          {items.length > 0 ? (
            <Text style={[typography.label, { color: colors.textMuted }]}>
              {`${formatNutrientTotal(totals.kcal, 'kcal').text} · ${formatNutrientTotal(totals.protein_g, 'g').text} protein`}
            </Text>
          ) : null}
        </View>
        {items.length === 0 ? (
          <Text style={[typography.body, { color: colors.textMuted }]}>
            Search below to add foods.
          </Text>
        ) : null}
        {items.map((item) => {
          const grams = Number(item.grams.replace(',', '.'));
          const kcal =
            item.macros_per_100g && Number.isFinite(grams)
              ? scaleMacros(item.macros_per_100g, grams).kcal
              : null;
          const error = errors.grams?.[item.key];
          return (
            <View key={item.key} style={{ gap: spacing.xs }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <Text
                    numberOfLines={1}
                    style={[typography.body, { color: colors.text, fontWeight: '600' }]}
                  >
                    {item.food_name}
                  </Text>
                  <Text style={[typography.caption, { color: colors.textMuted }]}>
                    {kcal === null ? '— kcal' : `${Math.round(kcal)} kcal`}
                  </Text>
                </View>
                <View
                  style={{
                    width: 96,
                    flexDirection: 'row',
                    alignItems: 'center',
                    borderWidth: 1,
                    borderColor: error ? colors.danger : colors.cardBorder,
                    borderRadius: radii.lg,
                    paddingHorizontal: spacing.md,
                  }}
                >
                  <TextInput
                    accessibilityLabel={`Grams of ${item.food_name}`}
                    value={item.grams}
                    onChangeText={(text) => setGrams(item.key, text)}
                    keyboardType="decimal-pad"
                    inputAccessoryViewID={NUMBER_PAD_DONE}
                    style={[
                      typography.body,
                      {
                        flex: 1,
                        color: colors.text,
                        paddingVertical: spacing.sm,
                        textAlign: 'right',
                      },
                    ]}
                  />
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.textMuted, marginLeft: spacing.xs },
                    ]}
                  >
                    g
                  </Text>
                </View>
                <Pressable
                  onPress={() => remove(item.key)}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${item.food_name}`}
                  hitSlop={10}
                >
                  <SymbolView name="xmark.circle.fill" tintColor={colors.textMuted} size={22} />
                </Pressable>
              </View>
              {error ? <ErrorText>{error}</ErrorText> : null}
            </View>
          );
        })}
        {errors.items ? <ErrorText>{errors.items}</ErrorText> : null}
      </View>

      <FoodSearchField value={query} onChangeText={setQuery} />
      {hasQuery ? <SearchResults query={debouncedQuery} onSelect={addFood} /> : null}

      {save.isError ? (
        <ErrorText>{errorMessage(save.error, 'That meal could not be saved.')}</ErrorText>
      ) : null}
      {archive.isError ? (
        <ErrorText>{errorMessage(archive.error, 'That meal could not be archived.')}</ErrorText>
      ) : null}
      <Button variant="soft"
        title={save.isPending ? 'Saving…' : 'Save meal'}
        disabled={save.isPending}
        onPress={onSave}
      />
      {existing ? (
        <Button
          title="Archive"
          variant="softOutline"
          disabled={archive.isPending}
          onPress={onArchive}
        />
      ) : null}
    </>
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
