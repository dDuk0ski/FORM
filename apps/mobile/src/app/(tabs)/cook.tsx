import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, SearchInput } from '@/components';
import { CookRecipeCard, CookingBar, LeftoversCard } from '@/components/cook';
import { usePantry } from '@/hooks/usePantry';
import { useRecipeLogs, useRecipes } from '@/hooks/useRecipes';
import { useShoppingList, useUpdateShoppingList } from '@/hooks/useShoppingList';
import { useToday } from '@/hooks/useToday';
import { cookSections, cookSummary, type CookCard, type CookSection } from '@/lib/cookSections';
import { todayLocal } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import { enterUp, layoutMotion } from '@/lib/motion';
import { formatKcalGrouped } from '@/lib/nutrition';
import { historyRows, type HistoryRow } from '@/lib/recipeHistory';
import { shortFoodName } from '@/lib/recipes';
import { isOnList } from '@/lib/shoppingList';
import { useTheme } from '@/theme';
import type { IsoDate, Macros } from '@/types/api';

// Cook: the seeded recipes grouped by how close the user is to cooking them (lib/cookSections):
// Ready now, One away (with a one-tap Add to list for the missing ingredient), Use it up (food
// about to expire), then everything else. Search narrows every section. "Cooked before" lists
// every recipe already made, the ones the pantry covers right now first.

const HISTORY_PREVIEW = 3;
/** "Everything else" can be most of the catalog; it opens with this many. */
const REST_PREVIEW = 4;

export default function CookScreen() {
  const { colors, spacing, radii, typography } = useTheme();
  const recipes = useRecipes();
  const pantry = usePantry();
  const today = useToday();
  const [query, setQuery] = useState('');
  const day = todayLocal();
  const logs = useRecipeLogs();
  const [showAllHistory, setShowAllHistory] = useState(false);

  const items = useMemo(() => pantry.data ?? [], [pantry.data]);
  const leftovers = items.filter((item) => item.recipe_log_id && item.quantity > 0);
  const sections = useMemo(
    () => cookSections(recipes.data ?? [], items, { query, today: day }),
    [recipes.data, items, query, day],
  );
  const searching = query.trim().length > 0;
  const loaded = !recipes.isPending && !pantry.isPending && !recipes.error;

  const history = useMemo(
    () => historyRows(logs.data ?? [], recipes.data ?? [], items),
    [logs.data, recipes.data, items],
  );
  const shownHistory = showAllHistory ? history : history.slice(0, HISTORY_PREVIEW);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.headerRecipes }}>
      <View style={{ width: '90%', alignSelf: 'center', marginTop: spacing.md, gap: spacing.xs }}>
        <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
          Cook
        </Text>
        <Text style={[typography.body, { color: colors.textSecondary }]}>
          {loaded ? cookSummary(sections) : 'What can you make with what you have?'}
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
              <Text style={[typography.sectionTitle, { color: colors.text }]}>
                Leftovers
              </Text>
              {leftovers.map((item) => (
                <LeftoversCard key={item.id} item={item} />
              ))}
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
            <View style={{ gap: spacing.xl }}>
              {!searching && sections.length > 0 && !sections.some((section) => section.key === 'ready') ? (
                <Text style={[typography.label, { color: colors.textMuted }]}>
                  Nothing is fully stocked yet. The closest recipes are first.
                </Text>
              ) : null}
              {sections.length === 0 ? (
                <Text style={[typography.body, { color: colors.textMuted }]}>
                  No recipes match “{query.trim()}”.
                </Text>
              ) : null}
              {sections.map((section) => (
                <RecipeSection
                  key={section.key}
                  section={section}
                  today={day}
                  remaining={today.data?.remaining}
                  // a search shows every match; otherwise the long tail starts folded
                  preview={section.key === 'rest' && !searching ? REST_PREVIEW : undefined}
                />
              ))}
            </View>
          )}

          {history.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text
                  style={[typography.sectionTitle, { flex: 1, color: colors.text }]}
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

function RecipeSection({
  section,
  today,
  remaining,
  preview,
}: {
  section: CookSection;
  today: IsoDate;
  remaining?: Macros;
  preview?: number;
}) {
  const { colors, spacing, typography } = useTheme();
  const [open, setOpen] = useState(false);
  const shopping = useShoppingList();
  const { mutate: updateList } = useUpdateShoppingList();
  const list = shopping.data ?? [];
  const folded = preview !== undefined && !open && section.cards.length > preview;
  const shown = folded ? section.cards.slice(0, preview) : section.cards;

  const toggleMissing = (card: CookCard) => {
    const status = card.missing[0];
    if (!status) return;
    haptics.select();
    updateList({
      type: 'toggleFood',
      item: {
        name: shortFoodName(status.ingredient.food_name),
        food_id: status.ingredient.food_id,
        grams: status.needed - status.have,
        recipe_name: card.recipe.name,
      },
    });
  };

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
          <Text
            accessibilityRole="header"
            style={[typography.sectionTitle, { color: colors.text }]}
          >
            {section.title}
          </Text>
          <Text style={[typography.label, { color: colors.textMuted }]}>
            {section.cards.length}
          </Text>
        </View>
        <Text style={[typography.label, { color: colors.textMuted }]}>{section.hint}</Text>
      </View>
      {/* cards slide into their new place when search or the pantry moves them */}
      {shown.map((card, index) => (
        <Animated.View
          key={card.recipe.id}
          entering={enterUp(Math.min(index, 6) * 30)}
          layout={layoutMotion}
        >
          <CookRecipeCard
            card={card}
            today={today}
            remaining={remaining}
            listed={
              section.key === 'one_away' && card.missing[0]
                ? isOnList(list, card.missing[0].ingredient.food_id)
                : undefined
            }
            onToggleList={section.key === 'one_away' ? () => toggleMissing(card) : undefined}
          />
        </Animated.View>
      ))}
      {preview !== undefined && section.cards.length > preview ? (
        <Pressable
          onPress={() => setOpen((value) => !value)}
          accessibilityRole="button"
          hitSlop={8}
          style={{ alignSelf: 'flex-start' }}
        >
          <Text style={[typography.label, { color: colors.link, fontWeight: '700' }]}>
            {open ? 'Show less' : `Show all ${section.cards.length}`}
          </Text>
        </Pressable>
      ) : null}
    </View>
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
