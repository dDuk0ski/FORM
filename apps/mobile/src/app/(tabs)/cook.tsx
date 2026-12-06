import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, SearchInput, SegmentedPill, type PillOption } from '@/components';
import { CookingBar, LeftoversCard } from '@/components/cook';
import { usePantry } from '@/hooks/usePantry';
import { useRecipeLogs, useRecipes } from '@/hooks/useRecipes';
import { todayLocal } from '@/lib/dates';
import { formatKcalGrouped } from '@/lib/nutrition';
import { historyRows, type HistoryRow } from '@/lib/recipeHistory';
import { pantryPicks, rankRecipes, type RecipeCard, type RecipeFilter } from '@/lib/recipes';
import { useTheme } from '@/theme';
import type { FoodId } from '@/types/api';

const FILTERS: PillOption<RecipeFilter>[] = [
  { value: 'cook_now', label: 'Cook now' },
  { value: 'all', label: 'All recipes' },
];

// Cook: the seeded recipes ranked against the pantry. "Cook now" shows only what the pantry
// covers in full (the same rule cook_recipe enforces). Tapping pantry foods narrows the list to
// recipes that use all of them. "Cooked before" lists every recipe already made, the ones the
// pantry covers right now first; it replaces the separate recipe history screen.

const HISTORY_PREVIEW = 3;
export default function CookScreen() {
  const { colors, spacing, radii, typography } = useTheme();
  const recipes = useRecipes();
  const pantry = usePantry();
  const [filter, setFilter] = useState<RecipeFilter>('cook_now');
  const [picked, setPicked] = useState<FoodId[]>([]);
  const [query, setQuery] = useState('');
  const logs = useRecipeLogs();
  const [showAllHistory, setShowAllHistory] = useState(false);

  const items = useMemo(() => pantry.data ?? [], [pantry.data]);
  const leftovers = items.filter((item) => item.recipe_log_id && item.quantity > 0);
  const picks = useMemo(() => pantryPicks(items, recipes.data ?? []), [items, recipes.data]);
  const cards = useMemo(
    () => rankRecipes(recipes.data ?? [], items, { filter, picked, query, today: todayLocal() }),
    [recipes.data, items, filter, picked, query],
  );

  const history = useMemo(
    () => historyRows(logs.data ?? [], recipes.data ?? [], items),
    [logs.data, recipes.data, items],
  );
  const shownHistory = showAllHistory ? history : history.slice(0, HISTORY_PREVIEW);

  const togglePick = (food: FoodId) =>
    setPicked((current) =>
      current.includes(food) ? current.filter((id) => id !== food) : [...current, food],
    );

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.headerRecipes }}>
      <View style={{ width: '90%', alignSelf: 'center', marginTop: spacing.md, gap: spacing.xs }}>
        <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
          Cook
        </Text>
        <Text style={[typography.body, { color: colors.textSecondary }]}>
          What can you make with what you have?
        </Text>
        <View style={{ marginTop: spacing.md, marginBottom: spacing.lg }}>
          <SearchInput
            variant="soft"
            value={query}
            onChangeText={setQuery}
            placeholder="Search recipes"
            accessibilityLabel="Search recipes"
          />
        </View>
      </View>

      <View
        style={{
          flex: 1,
          backgroundColor: colors.surface,
          borderTopLeftRadius: radii.sheet,
          borderTopRightRadius: radii.sheet,
        }}
      >
        <ScrollView
          contentContainerStyle={{
            width: '90%',
            alignSelf: 'center',
            paddingTop: spacing.xl,
            paddingBottom: spacing.xl,
            gap: spacing.lg,
          }}
        >
          <CookingBar />

          {leftovers.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              <Text style={[typography.heading, { color: colors.text, fontWeight: '700' }]}>
                Leftovers
              </Text>
              {leftovers.map((item) => (
                <LeftoversCard key={item.id} item={item} />
              ))}
            </View>
          ) : null}

          <SegmentedPill
            options={FILTERS}
            selected={filter}
            onSelect={setFilter}
            accessibilityLabel="Which recipes"
            height={44}
          />

          {picks.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              <Text style={[typography.heading, { color: colors.text, fontWeight: '700' }]}>
                What&apos;s cooking?
              </Text>
              <Text style={[typography.label, { color: colors.textMuted }]}>
                Pick foods from your pantry to use.
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {picks.map((pick) => {
                  const on = picked.includes(pick.food_id);
                  return (
                    <Pressable
                      key={pick.food_id}
                      onPress={() => togglePick(pick.food_id)}
                      accessibilityRole="checkbox"
                      accessibilityLabel={pick.label}
                      accessibilityState={{ checked: on }}
                      style={({ pressed }) => ({
                        paddingVertical: spacing.sm,
                        paddingHorizontal: spacing.lg,
                        borderRadius: radii.pill,
                        borderWidth: 1,
                        borderColor: on ? colors.primarySoftBorder : colors.chipBorder,
                        backgroundColor: on ? colors.primarySoft : colors.surface,
                        opacity: pressed ? 0.8 : 1,
                      })}
                    >
                      <Text style={[typography.label, { color: colors.text, fontWeight: '700' }]}>
                        {pick.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {recipes.isPending || pantry.isPending ? (
            <ActivityIndicator accessibilityLabel="Loading recipes" />
          ) : recipes.error ? (
            <View style={{ gap: spacing.md }}>
              <Text style={[typography.body, { color: colors.danger }]}>
                {recipes.error.message}
              </Text>
              <Button title="Retry" variant="secondary" onPress={() => void recipes.refetch()} />
            </View>
          ) : (
            <View style={{ gap: spacing.md }}>
              <Text style={[typography.heading, { color: colors.text, fontWeight: '700' }]}>
                {cards.length === 1 ? '1 recipe' : `${cards.length} recipes`}
              </Text>
              {cards.length === 0 ? (
                <Text style={[typography.body, { color: colors.textMuted }]}>
                  {filter === 'cook_now'
                    ? 'Your pantry does not cover a full recipe yet. Try All recipes to see what you are close to.'
                    : 'No recipes match.'}
                </Text>
              ) : null}
              {/* cards slide into their new order when the filter, search or picks change */}
              {cards.map((card, index) => (
                <Animated.View
                  key={card.recipe.id}
                  entering={FadeInDown.delay(Math.min(index, 6) * 40).duration(260)}
                  layout={LinearTransition.springify().damping(20)}
                >
                  <RecipeRow card={card} />
                </Animated.View>
              ))}
            </View>
          )}

          {history.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text
                  style={[typography.heading, { flex: 1, color: colors.text, fontWeight: '700' }]}
                >
                  Cooked before
                </Text>
                {history.length > HISTORY_PREVIEW ? (
                  <Pressable
                    onPress={() => setShowAllHistory((open) => !open)}
                    accessibilityRole="button"
                    hitSlop={8}
                  >
                    <Text style={[typography.label, { color: colors.link, fontWeight: '700' }]}>
                      {showAllHistory ? 'Show less' : `Show all ${history.length}`}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              {shownHistory.map((row) => (
                <HistoryItem key={row.recipe.id} row={row} />
              ))}
            </View>
          ) : null}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

function RecipeRow({ card }: { card: RecipeCard }) {
  const { colors, spacing, radii, typography } = useTheme();
  const { recipe, match, useSoon } = card;
  const kcal = formatKcalGrouped(recipe.per_serving.kcal);
  const protein = Math.round(recipe.per_serving.protein_g);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: recipe.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${recipe.name}, ${recipe.minutes} minutes, ${kcal} calories per serving, ${match.haveCount} of ${match.total} ingredients`}
      style={({ pressed }) => ({
        padding: spacing.lg,
        borderRadius: radii.xlSoft,
        borderWidth: 1,
        borderColor: colors.cardBorder,
        backgroundColor: match.makeable ? colors.primarySoft : colors.surface,
        gap: spacing.xs,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}>
        <Text style={[typography.heading, { flex: 1, color: colors.text, fontWeight: '700' }]}>
          {recipe.name}
        </Text>
        <HaveBadge have={match.haveCount} total={match.total} />
      </View>
      <Text style={[typography.label, { color: colors.textSecondary }]}>
        {recipe.minutes} min · {kcal} kcal · {protein} g protein per serving
      </Text>
      {useSoon ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <SymbolView name="clock" tintColor={colors.warning} size={14} />
          <Text style={[typography.label, { color: colors.warning }]}>
            Uses your {useSoon.name.toLowerCase()} before it expires
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function HistoryItem({ row }: { row: HistoryRow }) {
  const { colors, spacing, radii, typography } = useTheme();
  const { recipe, cooks, makeable, missing } = row;
  const kcal = formatKcalGrouped(recipe.per_serving.kcal);
  const times = cooks === 1 ? 'once' : `${cooks} times`;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: recipe.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${recipe.name}, cooked ${times}, ${makeable ? 'you have everything' : `missing ${missing}`}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.lg,
        borderRadius: radii.xlSoft,
        backgroundColor: colors.surfaceMuted,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>
          {recipe.name}
        </Text>
        <Text style={[typography.label, { color: colors.textSecondary }]}>
          Cooked {times} · {kcal} kcal a serving
        </Text>
      </View>
      <Text
        style={[
          typography.label,
          { color: makeable ? colors.link : colors.textMuted, fontWeight: '700' },
        ]}
      >
        {makeable ? 'Ready' : `Missing ${missing}`}
      </Text>
    </Pressable>
  );
}

function HaveBadge({ have, total }: { have: number; total: number }) {
  const { colors, spacing, radii, typography } = useTheme();
  const all = have === total;
  return (
    <View
      style={{
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.xs / 2,
        borderRadius: radii.pill,
        backgroundColor: all ? colors.link : colors.surfaceMuted,
      }}
    >
      <Text style={[typography.label, { color: all ? colors.stepperText : colors.textSecondary }]}>
        {all ? 'Ready' : `${have}/${total}`}
      </Text>
    </View>
  );
}
