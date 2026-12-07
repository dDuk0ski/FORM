import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { useLogSavedMeal, useSavedMeals } from '@/hooks/useSavedMeals';
import { errorMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { formatNutrientTotal } from '@/lib/nutrition';
import { itemSummary, mealSlotFor, savedMealTotals } from '@/lib/savedMeals';
import { useTheme } from '@/theme';
import type { MealType } from '@/types/food';
import type { SavedMeal } from '@/types/savedMeal';

import { AddCircle } from './AddCircle';
import { MEAL_ROW_LABELS } from './MealRow';

type SavedMealsSectionProps = {
  /** Meals that have food logged today: each gets "Save <meal> as a meal". */
  loggedMeals: readonly MealType[];
};

/**
 * Saved meals on Log food: each one logs in one tap (its "+"), at its own meal or the one for
 * the time of day. Tapping the name opens it for editing (rename, foods, archive). Below,
 * "Save breakfast as a meal" for each meal logged today, and "New saved meal" to build one.
 */
export function SavedMealsSection({ loggedMeals }: SavedMealsSectionProps) {
  const { colors, spacing, typography } = useTheme();
  const saved = useSavedMeals();
  const logMeal = useLogSavedMeal();
  const [status, setStatus] = useState<string | null>(null);

  const log = (meal: SavedMeal) => {
    if (logMeal.isPending) return;
    const slot = mealSlotFor(meal);
    setStatus(null);
    logMeal.mutate(
      { saved: meal, meal: slot },
      {
        onSuccess: () => {
          haptics.success();
          setStatus(`Logged “${meal.name}” to ${MEAL_ROW_LABELS[slot]}.`);
        },
      },
    );
  };

  const meals = saved.data ?? [];

  return (
    <View style={{ gap: spacing.md }}>
      <Text
        accessibilityRole="header"
        style={[typography.label, { color: colors.textMuted, textAlign: 'center' }]}
      >
        Saved meals
      </Text>
      {saved.isError ? (
        <Text style={[typography.caption, { color: colors.danger }]}>
          {errorMessage(saved.error, 'Your saved meals could not be loaded.')}
        </Text>
      ) : null}
      {meals.map((meal) => {
        const kcal = formatNutrientTotal(savedMealTotals(meal.items).kcal, 'kcal');
        return (
          <View
            key={meal.id}
            style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}
          >
            <Pressable
              style={{ flex: 1 }}
              onPress={() => router.push({ pathname: '/saved-meal', params: { id: meal.id } })}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${meal.name}`}
            >
              <Text
                numberOfLines={1}
                style={[typography.body, { color: colors.text, fontWeight: '600' }]}
              >
                {meal.name}
              </Text>
              <Text numberOfLines={1} style={[typography.caption, { color: colors.textMuted }]}>
                {`${kcal.text} · ${itemSummary(meal.items)}`}
              </Text>
            </Pressable>
            <AddCircle onPress={() => log(meal)} accessibilityLabel={`Log ${meal.name}`} />
          </View>
        );
      })}
      {!saved.isLoading && meals.length === 0 && !saved.isError ? (
        <Text style={[typography.caption, { color: colors.textMuted, textAlign: 'center' }]}>
          Save a meal you eat often, then log it in one tap.
        </Text>
      ) : null}
      {status ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[typography.caption, { color: colors.success }]}
        >
          {status}
        </Text>
      ) : null}
      {logMeal.isError ? (
        <Text accessibilityRole="alert" style={[typography.caption, { color: colors.danger }]}>
          {errorMessage(logMeal.error, 'That meal could not be logged.')}
        </Text>
      ) : null}
      {loggedMeals.map((meal) => (
        <Pressable
          key={meal}
          onPress={() => router.push({ pathname: '/saved-meal', params: { fromMeal: meal } })}
          accessibilityRole="button"
          hitSlop={6}
          style={{ alignSelf: 'center' }}
        >
          <Text style={[typography.label, { color: colors.text, textDecorationLine: 'underline' }]}>
            {`Save ${MEAL_ROW_LABELS[meal].toLowerCase()} as a meal`}
          </Text>
        </Pressable>
      ))}
      <Button
        title="New saved meal"
        variant="softOutline"
        onPress={() => router.push('/saved-meal')}
      />
    </View>
  );
}
