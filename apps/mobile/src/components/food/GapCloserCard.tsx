import { useQueries } from '@tanstack/react-query';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { foodService } from '@/api/foods';
import { Button, SegmentedPill } from '@/components';
import { InfoChip, UndoToast } from '@/components/cook/RecipeBits';
import { useLogFood, useRemoveLogEntry } from '@/hooks/useFoodLog';
import { foodDetailKey } from '@/hooks/useFoodSearch';
import { useGapCloser } from '@/hooks/useGapCloser';
import {
  MEAL_SIZES,
  gapCloserErrorMessage,
  mealForSize,
  orList,
  shortfallAmount,
  suggestionToLogs,
  targetsHit,
} from '@/lib/gapCloser';
import { formatGrams, formatKcalGrouped, mealLabel } from '@/lib/nutrition';
import { shortFoodName } from '@/lib/recipes';
import { useTheme } from '@/theme';
import type { GapCloserShortfall, GapCloserSuggestion, Macros, MealSize } from '@/types/api';
import type { MealType } from '@/types/food';

const MAX_ITEMS = 3;

type GapCloserCardProps = { remaining: Macros };

// kcalLeft is worked out when logging, before /today refreshes, as on the recipe screen.
type Logged = { ids: string[]; meal: MealType; kcal: number; kcalLeft: number };

/**
 * "What to eat next" on Today, in the Quick Recipe sheet's style: pick a size, ask POST
 * /gap-closer, and eat one of the two or three options in one tap. Right after, "Added to
 * Snack · Undo" removes what it logged.
 */
export function GapCloserCard({ remaining }: GapCloserCardProps) {
  const { colors, spacing, typography } = useTheme();
  const [size, setSize] = useState<MealSize>('meal');
  const [logged, setLogged] = useState<Logged | null>(null);
  const [logError, setLogError] = useState<string | null>(null);
  const suggest = useGapCloser();
  const logFood = useLogFood();
  const removeLog = useRemoveLogEntry();

  const ask = () => {
    setLogged(null);
    setLogError(null);
    suggest.mutate({ meal_size: size, max_items: MAX_ITEMS, exclude_food_ids: [] });
  };

  const eat = async (suggestion: GapCloserSuggestion) => {
    setLogError(null);
    const meal = mealForSize(size);
    const ids: string[] = [];
    try {
      // Sequential, so a failure part-way leaves a clear state; each id makes a retry safe.
      for (const log of suggestionToLogs(suggestion, meal)) {
        await logFood.mutateAsync(log);
        ids.push(log.id);
      }
      const kcal = Math.round(suggestion.totals.kcal);
      setLogged({ ids, meal, kcal, kcalLeft: Math.max(0, Math.round(remaining.kcal - kcal)) });
      suggest.reset();
    } catch (error) {
      setLogError(error instanceof Error ? error.message : 'Could not log that.');
    }
  };

  const undo = async () => {
    if (!logged) return;
    setLogError(null);
    try {
      for (const id of logged.ids) {
        await removeLog.mutateAsync(id);
      }
      setLogged(null);
    } catch (error) {
      setLogError(error instanceof Error ? error.message : 'Could not undo that.');
    }
  };

  const data = suggest.data;
  const busy = suggest.isPending || logFood.isPending || removeLog.isPending;
  return (
    <View style={{ gap: spacing.md }}>
      <View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
            What to eat next
          </Text>
          <SymbolView name="sparkle" size={15} tintColor={colors.onBriefChipNutrient} />
        </View>
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          From your pantry · {formatKcalGrouped(Math.max(0, Math.round(remaining.kcal)))} kcal and{' '}
          {formatGrams(Math.max(0, remaining.protein_g))} g protein left
        </Text>
      </View>

      <SegmentedPill
        options={MEAL_SIZES}
        selected={size}
        onSelect={setSize}
        accessibilityLabel="Suggestion size"
        height={42}
      />

      {logged ? (
        <UndoToast
          title={`Added to ${mealLabel(logged.meal)}`}
          detail={`${formatKcalGrouped(logged.kcal)} kcal · ${formatKcalGrouped(logged.kcalLeft)} kcal left today`}
          onUndo={() => void undo()}
          undoing={removeLog.isPending}
        />
      ) : null}

      <Button
        title={data ? 'Suggest again' : 'Suggest from my pantry'}
        variant={data ? 'softOutline' : 'soft'}
        disabled={busy}
        onPress={ask}
      />

      {suggest.isPending ? <ActivityIndicator accessibilityLabel="Finding suggestions" /> : null}
      {suggest.error ? (
        <Text accessibilityRole="alert" style={[typography.body, { color: colors.danger }]}>
          {gapCloserErrorMessage(suggest.error)}
        </Text>
      ) : null}
      {logError ? (
        <Text accessibilityRole="alert" style={[typography.body, { color: colors.danger }]}>
          {logError}
        </Text>
      ) : null}
      {data && data.suggestions.length === 0 && !data.shortfall ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <SymbolView
            name={targetsHit(data.remaining) ? 'checkmark.circle.fill' : 'tray'}
            size={20}
            tintColor={targetsHit(data.remaining) ? colors.foodTabSage : colors.textMuted}
          />
          <Text style={[typography.body, { flex: 1, color: colors.textMuted }]}>
            {targetsHit(data.remaining)
              ? "You have hit today's targets. Nothing more needed."
              : 'Nothing in your pantry fits right now.'}
          </Text>
        </View>
      ) : null}
      {data?.suggestions.map((suggestion) => (
        <Suggestion
          key={suggestion.rank}
          suggestion={suggestion}
          disabled={busy}
          onEat={() => void eat(suggestion)}
        />
      ))}
      {data?.shortfall ? <ShortfallNote shortfall={data.shortfall} /> : null}
    </View>
  );
}

/** What the pantry is missing, and which foods would cover it with the fewest extra calories. */
function ShortfallNote({ shortfall }: { shortfall: GapCloserShortfall }) {
  const { colors, spacing, radii, typography } = useTheme();
  const foods = useQueries({
    queries: shortfall.suggested_foods.map((id) => ({
      queryKey: foodDetailKey(id),
      queryFn: () => foodService.getFood(id),
      staleTime: 5 * 60_000,
      retry: false,
    })),
  });
  const names = foods
    .map((query) => query.data?.name.split(',')[0]?.trim().toLowerCase())
    .filter((name): name is string => Boolean(name));
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radii.xlSoft,
        backgroundColor: colors.notInPantry,
      }}
    >
      <SymbolView name="plus.circle" size={22} tintColor={colors.missingIngredient} />
      <Text style={[typography.label, { flex: 1, color: colors.onNotInPantry }]}>
        Your pantry can&apos;t close the gap. About{' '}
        {shortfallAmount(shortfall.nutrient, shortfall.amount)} would
        {names.length ? `, from ${orList(names)}` : ''}.
      </Text>
    </View>
  );
}

type SuggestionProps = {
  suggestion: GapCloserSuggestion;
  disabled: boolean;
  onEat: () => void;
};

function Suggestion({ suggestion, disabled, onEat }: SuggestionProps) {
  const { colors, spacing, radii, typography } = useTheme();
  const { totals } = suggestion;
  const title = suggestion.items.map((item) => shortFoodName(item.name)).join(' + ');
  return (
    <View
      accessibilityLabel={`Option ${suggestion.rank}`}
      style={{
        gap: spacing.sm,
        padding: spacing.lg,
        borderRadius: radii.xlSoft,
        borderWidth: 1,
        borderColor: colors.cardBorder,
        backgroundColor: colors.surface,
      }}
    >
      <Text style={[typography.caption, { color: colors.textMuted, fontWeight: '700' }]}>
        Option {suggestion.rank}
      </Text>
      <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>{title}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
        <InfoChip small label={`${formatKcalGrouped(Math.round(totals.kcal))} kcal`} />
        <InfoChip small tone="protein" label={`${Math.round(totals.protein_g)} g P`} />
        <InfoChip small tone="pantry" label={`${Math.round(suggestion.fit * 100)}% fit`} />
      </View>
      <View style={{ gap: 2 }}>
        {suggestion.items.map((item) => (
          <View
            key={item.pantry_item_id}
            style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md }}
          >
            <Text style={[typography.label, { flex: 1, color: colors.textSecondary }]}>
              {item.name}
            </Text>
            <Text style={[typography.label, { color: colors.text, fontWeight: '600' }]}>
              {formatGrams(item.grams)} g
            </Text>
          </View>
        ))}
      </View>
      <Text style={[typography.caption, { color: colors.textMuted }]}>
        {Math.round(totals.carb_g)} g carbs · {Math.round(totals.fat_g)} g fat
      </Text>
      {suggestion.reason ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <SymbolView name="sparkle" size={12} tintColor={colors.onBriefChipNutrient} />
          <Text style={[typography.label, { flex: 1, color: colors.textSecondary }]}>
            {suggestion.reason}
          </Text>
        </View>
      ) : null}
      <Button
        title={`Eat This +${formatKcalGrouped(Math.round(totals.kcal))} kcal`}
        variant="soft"
        disabled={disabled}
        onPress={onEat}
      />
    </View>
  );
}
