import { useQueries } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Button, Card, Pill, SegmentedControl } from '@/components';
import { foodService } from '@/api/foods';
import { useLogFood } from '@/hooks/useFoodLog';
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
import { formatGrams, formatKcalGrouped } from '@/lib/nutrition';
import type { GapCloserShortfall, GapCloserSuggestion, Macros, MealSize } from '@/types/api';
import { useTheme } from '@/theme';

const MAX_ITEMS = 3;

type GapCloserCardProps = { remaining: Macros };

/** "What should I eat next": asks POST /gap-closer on a tap and logs the option picked. */
export function GapCloserCard({ remaining }: GapCloserCardProps) {
  const { colors, typography } = useTheme();
  const [size, setSize] = useState<MealSize>('meal');
  const [logged, setLogged] = useState<number | null>(null);
  const suggest = useGapCloser();
  const logFood = useLogFood();
  const [logError, setLogError] = useState<string | null>(null);

  const ask = () => {
    setLogged(null);
    setLogError(null);
    suggest.mutate({ meal_size: size, max_items: MAX_ITEMS, exclude_food_ids: [] });
  };

  const logSuggestion = async (suggestion: GapCloserSuggestion) => {
    setLogError(null);
    try {
      // Sequential, so a failure part-way leaves a clear state; each id makes a retry safe.
      for (const log of suggestionToLogs(suggestion, mealForSize(size))) {
        await logFood.mutateAsync(log);
      }
      setLogged(suggestion.rank);
      suggest.reset();
    } catch (error) {
      setLogError(error instanceof Error ? error.message : 'Could not log that.');
    }
  };

  const data = suggest.data;
  return (
    <Card>
      <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
        What to eat next
      </Text>
      <Text style={[typography.body, { color: colors.textMuted }]}>
        From your pantry, for the {formatKcalGrouped(remaining.kcal)} kcal and{' '}
        {formatGrams(remaining.protein_g)} g protein you have left.
      </Text>
      <SegmentedControl
        options={MEAL_SIZES}
        value={size}
        onChange={setSize}
        accessibilityLabel="Suggestion size"
      />
      <Button
        title={data ? 'Suggest again' : 'Suggest from my pantry'}
        disabled={suggest.isPending || logFood.isPending}
        onPress={ask}
      />
      {suggest.isPending ? <ActivityIndicator accessibilityLabel="Finding suggestions" /> : null}
      {suggest.error ? (
        <Text accessibilityRole="alert" style={[typography.body, { color: colors.danger }]}>
          {gapCloserErrorMessage(suggest.error)}
        </Text>
      ) : null}
      {logged !== null ? (
        <Text accessibilityLiveRegion="polite" style={[typography.body, { color: colors.success }]}>
          Logged option {logged}.
        </Text>
      ) : null}
      {logError ? (
        <Text accessibilityRole="alert" style={[typography.body, { color: colors.danger }]}>
          {logError}
        </Text>
      ) : null}
      {data && data.suggestions.length === 0 && !data.shortfall ? (
        <Text style={[typography.body, { color: colors.textMuted }]}>
          {targetsHit(data.remaining)
            ? 'You have hit today\'s targets. Nothing more needed.'
            : 'Nothing in your pantry fits right now.'}
        </Text>
      ) : null}
      {data?.suggestions.map((suggestion) => (
        <Suggestion
          key={suggestion.rank}
          suggestion={suggestion}
          disabled={logFood.isPending}
          onLog={() => void logSuggestion(suggestion)}
        />
      ))}
      {data?.shortfall ? <ShortfallNote shortfall={data.shortfall} /> : null}
    </Card>
  );
}

/** What the pantry is missing, and which foods would cover it with the fewest extra calories. */
function ShortfallNote({ shortfall }: { shortfall: GapCloserShortfall }) {
  const { colors, typography } = useTheme();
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
    <Text style={[typography.caption, { color: colors.warning }]}>
      Your pantry can&apos;t close the gap. About {shortfallAmount(shortfall.nutrient, shortfall.amount)}{' '}
      would{names.length ? `, from ${orList(names)}` : ''}.
    </Text>
  );
}

type SuggestionProps = {
  suggestion: GapCloserSuggestion;
  disabled: boolean;
  onLog: () => void;
};

function Suggestion({ suggestion, disabled, onLog }: SuggestionProps) {
  const { colors, spacing, radii, typography } = useTheme();
  const { totals } = suggestion;
  return (
    <View
      style={{
        gap: spacing.xs,
        padding: spacing.md,
        borderRadius: radii.md,
        backgroundColor: colors.surfaceMuted,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={[typography.label, { color: colors.text }]}>Option {suggestion.rank}</Text>
        <Pill label={`${Math.round(suggestion.fit * 100)}% fit`} tone="success" />
      </View>
      {suggestion.items.map((item) => (
        <Text key={item.pantry_item_id} style={[typography.body, { color: colors.text }]}>
          {formatGrams(item.grams)} g {item.name}
        </Text>
      ))}
      <Text style={[typography.caption, { color: colors.textMuted }]}>
        {formatKcalGrouped(totals.kcal)} kcal · {formatGrams(totals.protein_g)} g protein ·{' '}
        {formatGrams(totals.carb_g)} g carbs · {formatGrams(totals.fat_g)} g fat
      </Text>
      <Text style={[typography.caption, { color: colors.textMuted }]}>{suggestion.reason}</Text>
      <Button
        title={`Log option ${suggestion.rank}`}
        variant="secondary"
        disabled={disabled}
        onPress={onLog}
      />
    </View>
  );
}
