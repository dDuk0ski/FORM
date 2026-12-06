import { useQueries } from '@tanstack/react-query';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';

import { foodService } from '@/api/foods';
import { Button, SegmentedPill } from '@/components';
import { InfoChip, UndoToast } from '@/components/cook/RecipeBits';
import { PressableScale } from '@/components/motion';
import { useLogFood, useRemoveLogEntry } from '@/hooks/useFoodLog';
import { foodDetailKey } from '@/hooks/useFoodSearch';
import { useGapCloser } from '@/hooks/useGapCloser';
import {
  MEAL_SIZES,
  gapCloserErrorMessage,
  mealForSize,
  mealName,
  orList,
  shortfallAmount,
  suggestionToLogs,
  targetsHit,
} from '@/lib/gapCloser';
import { haptics } from '@/lib/haptics';
import { formatGrams, formatKcalGrouped, mealLabel } from '@/lib/nutrition';
import { useTheme } from '@/theme';
import type { GapCloserShortfall, GapCloserSuggestion, Macros, MealSize } from '@/types/api';
import type { MealType } from '@/types/food';

const MAX_ITEMS = 3;
const LAYOUT = LinearTransition.springify().damping(20);

type GapCloserCardProps = { remaining: Macros };

// kcalLeft is worked out when logging, before /today refreshes, as on the recipe screen.
type Logged = { ids: string[]; meal: MealType; kcal: number; kcalLeft: number };

/**
 * The pantry half of "What to eat next" on Today: pick a size and POST /gap-closer answers right
 * away (and again on every size change or refresh). The best option is shown in full with one
 * "Eat this" tap; the others sit under it as one-line alternatives that open in its place.
 * Right after eating, "Added to Snack · Undo" removes what it logged.
 */
export function GapCloserCard({ remaining }: GapCloserCardProps) {
  const { colors, spacing, typography } = useTheme();
  const [size, setSize] = useState<MealSize>('meal');
  const [picked, setPicked] = useState(0);
  const [logged, setLogged] = useState<Logged | null>(null);
  const [logError, setLogError] = useState<string | null>(null);
  const suggest = useGapCloser();
  const logFood = useLogFood();
  const removeLog = useRemoveLogEntry();
  const { mutate: ask } = suggest;

  // Ask on first show and whenever the size changes: there is no separate "suggest" step.
  useEffect(() => {
    ask({ meal_size: size, max_items: MAX_ITEMS, exclude_food_ids: [] });
  }, [size, ask]);

  const refresh = () => {
    setLogged(null);
    setLogError(null);
    setPicked(0);
    ask({ meal_size: size, max_items: MAX_ITEMS, exclude_food_ids: [] });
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
      haptics.success();
      setLogged({ ids, meal, kcal, kcalLeft: Math.max(0, Math.round(remaining.kcal - kcal)) });
      suggest.reset();
    } catch (error) {
      haptics.error();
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
      haptics.tap();
      setLogged(null);
    } catch (error) {
      setLogError(error instanceof Error ? error.message : 'Could not undo that.');
    }
  };

  const data = suggest.data;
  const busy = suggest.isPending || logFood.isPending || removeLog.isPending;
  const best = data?.suggestions[picked];
  const others = data?.suggestions.filter((_, index) => index !== picked) ?? [];

  return (
    <Animated.View layout={LAYOUT} style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text style={[typography.label, { flex: 1, color: colors.textSecondary, fontWeight: '700' }]}>
          Or eat from your pantry
        </Text>
        <Pressable
          onPress={refresh}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Suggest again"
          hitSlop={10}
          style={{ opacity: busy ? 0.4 : 1 }}
        >
          <SymbolView name="arrow.triangle.2.circlepath" size={16} tintColor={colors.link} />
        </Pressable>
      </View>

      <SegmentedPill
        options={MEAL_SIZES}
        selected={size}
        onSelect={(next) => {
          if (next !== size) haptics.select();
          setLogged(null);
          setLogError(null);
          setPicked(0);
          setSize(next);
        }}
        accessibilityLabel="Suggestion size"
        height={38}
      />

      {logged ? (
        <Animated.View entering={FadeInDown.springify().damping(18)} exiting={FadeOut.duration(150)}>
          <UndoToast
            title={`Added to ${mealLabel(logged.meal)}`}
            detail={`${formatKcalGrouped(logged.kcal)} kcal · ${formatKcalGrouped(logged.kcalLeft)} kcal left today`}
            onUndo={() => void undo()}
            undoing={removeLog.isPending}
          />
        </Animated.View>
      ) : null}

      {suggest.isPending ? <ActivityIndicator accessibilityLabel="Finding suggestions" /> : null}
      {suggest.error ? (
        <View style={{ gap: spacing.sm }}>
          <Text accessibilityRole="alert" style={[typography.body, { color: colors.danger }]}>
            {gapCloserErrorMessage(suggest.error)}
          </Text>
          <Button title="Try again" variant="softOutline" onPress={refresh} />
        </View>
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

      {best ? (
        <Animated.View key={best.rank} entering={FadeIn.duration(220)} layout={LAYOUT}>
          <Suggestion suggestion={best} disabled={busy} onEat={() => void eat(best)} />
        </Animated.View>
      ) : null}
      {others.map((other) => (
        <Animated.View key={other.rank} entering={FadeIn.duration(220)} layout={LAYOUT}>
          <Alternative
            suggestion={other}
            disabled={busy}
            onPick={() => {
              haptics.select();
              setPicked(data!.suggestions.indexOf(other));
            }}
          />
        </Animated.View>
      ))}
      {data?.shortfall ? <ShortfallNote shortfall={data.shortfall} /> : null}
    </Animated.View>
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
  const title = mealName(suggestion.items.map((item) => item.name));
  return (
    <View
      accessibilityLabel={title}
      style={{
        gap: spacing.sm,
        padding: spacing.lg,
        borderRadius: radii.xlSoft,
        borderWidth: 1,
        borderColor: colors.cardBorder,
        backgroundColor: colors.surface,
      }}
    >
      <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>{title}</Text>
      {suggestion.reason ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <SymbolView name="sparkle" size={12} tintColor={colors.onBriefChipNutrient} />
          <Text style={[typography.label, { flex: 1, color: colors.textSecondary }]}>
            {suggestion.reason}
          </Text>
        </View>
      ) : null}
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
      <Button
        title={`Eat this · ${formatKcalGrouped(Math.round(totals.kcal))} kcal`}
        variant="soft"
        disabled={disabled}
        onPress={onEat}
      />
    </View>
  );
}

/** A runner-up: one line, tap to open it in the big card's place. */
function Alternative({
  suggestion,
  disabled,
  onPick,
}: {
  suggestion: GapCloserSuggestion;
  disabled: boolean;
  onPick: () => void;
}) {
  const { colors, spacing, radii, typography } = useTheme();
  const title = mealName(suggestion.items.map((item) => item.name));
  return (
    <PressableScale
      onPress={onPick}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`Or ${title}, ${Math.round(suggestion.totals.kcal)} kcal`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.md,
        borderRadius: radii.lg,
        backgroundColor: colors.surfaceMuted,
      }}
    >
      <Text style={[typography.label, { color: colors.textMuted }]}>or</Text>
      <Text
        numberOfLines={1}
        style={[typography.label, { flex: 1, color: colors.text, fontWeight: '600' }]}
      >
        {title}
      </Text>
      <Text style={[typography.label, { color: colors.textSecondary }]}>
        {formatKcalGrouped(Math.round(suggestion.totals.kcal))} kcal
      </Text>
      <SymbolView name="chevron.right" size={12} tintColor={colors.textMuted} />
    </PressableScale>
  );
}
