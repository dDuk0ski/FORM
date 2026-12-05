import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components';
import { InfoChip } from '@/components/cook/RecipeBits';
import { RoundBackButton, TabbedRow } from '@/components/food';
import { usePantry } from '@/hooks/usePantry';
import { useQuickRecipes } from '@/hooks/useQuickRecipes';
import { useRecipeLogs, useRecipes } from '@/hooks/useRecipes';
import { useToday } from '@/hooks/useToday';
import { formatKcalGrouped } from '@/lib/nutrition';
import { recipeVisual } from '@/lib/quickRecipe';
import { historyRows, type HistoryRow } from '@/lib/recipeHistory';
import { useTheme } from '@/theme';

// The "recipe history" frame: what is left of today's targets, then every recipe the user
// has cooked, the ones the pantry covers right now first. Before anything has been cooked it
// lists the Quick recipes instead (the pantry covers them and they fit the calories left).
// Each row opens its recipe screen.
export default function RecipeHistoryScreen() {
  const { colors, spacing, radii, typography } = useTheme();
  const logs = useRecipeLogs();
  const recipes = useRecipes();
  const pantry = usePantry();
  const today = useToday();
  const quick = useQuickRecipes();
  const remaining = today.data?.remaining;

  const history = useMemo(
    () => historyRows(logs.data ?? [], recipes.data ?? [], pantry.data ?? []),
    [logs.data, recipes.data, pantry.data],
  );
  const fallback = history.length === 0;
  const rows: HistoryRow[] = fallback
    ? quick.picks.map(({ recipe }) => ({ recipe, cooks: 0, makeable: true, missing: 0 }))
    : history;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.headerRecipes }}>
      <View
        style={{ width: '90%', alignSelf: 'center', gap: spacing.md, marginBottom: spacing.lg }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <RoundBackButton onPress={() => router.back()} />
          <Text
            accessibilityRole="header"
            style={[
              typography.heading,
              { flex: 1, textAlign: 'center', color: colors.text, fontWeight: '700' },
            ]}
          >
            Recipes
          </Text>
          <View style={{ width: 44 }} />
        </View>
        <View>
          <Text style={[typography.heading, { color: colors.text, fontWeight: '700' }]}>
            Based on your pantry
          </Text>
          <Text style={[typography.label, { color: colors.textSecondary }]}>
            Choose one meal to help hit your remaining daily macros.
          </Text>
        </View>
        {remaining ? (
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <LeftBox
              label="Calories"
              value={`${formatKcalGrouped(Math.max(0, Math.round(remaining.kcal)))} left`}
            />
            <LeftBox
              label="Protein"
              value={`${Math.max(0, Math.round(remaining.protein_g))}g left`}
            />
            <LeftBox label="Carbs" value={`${Math.max(0, Math.round(remaining.carb_g))}g left`} />
          </View>
        ) : null}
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
            paddingVertical: spacing.lg,
            gap: spacing.md,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={[typography.body, { color: colors.text, fontWeight: '600' }]}>
              {fallback ? 'You can make now' : 'History'}
            </Text>
            {rows.length > 0 ? (
              <Text style={[typography.body, { color: colors.textMuted }]}>
                {rows.length} {rows.length === 1 ? 'meal' : 'meals'}
              </Text>
            ) : null}
          </View>
          {logs.isPending || recipes.isPending ? (
            <ActivityIndicator accessibilityLabel="Loading history" />
          ) : logs.error ? (
            <View style={{ gap: spacing.md }}>
              <Text style={[typography.body, { color: colors.danger }]}>{logs.error.message}</Text>
              <Button title="Retry" variant="secondary" onPress={() => void logs.refetch()} />
            </View>
          ) : rows.length === 0 ? (
            <Text style={[typography.body, { color: colors.textMuted }]}>
              Nothing cooked yet, and nothing in your pantry makes a full recipe that fits today.
              Recipes you cook show up here.
            </Text>
          ) : (
            <>
              {fallback ? (
                <Text style={[typography.label, { color: colors.textMuted }]}>
                  Nothing cooked yet. These fit what is left of today; recipes you cook show up
                  here.
                </Text>
              ) : null}
              {rows.map((row) => (
                <HistoryItem key={row.recipe.id} row={row} />
              ))}
            </>
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

function LeftBox({ label, value }: { label: string; value: string }) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label} ${value}`}
      style={{
        flex: 1,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.md,
        borderRadius: radii.lg,
        backgroundColor: colors.surface,
      }}
    >
      <Text style={[typography.caption, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[typography.label, { color: colors.text, fontWeight: '700' }]}>{value}</Text>
    </View>
  );
}

function HistoryItem({ row }: { row: HistoryRow }) {
  const { colors, spacing, typography } = useTheme();
  const { recipe, cooks, makeable, missing } = row;
  const visual = recipeVisual(recipe);
  const per = recipe.per_serving;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: recipe.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${recipe.name}, ${recipe.minutes} minutes, ${Math.round(per.kcal)} kcal, ${Math.round(per.protein_g)} grams protein, ${cooks === 0 ? 'not cooked yet' : `cooked ${cooks} ${cooks === 1 ? 'time' : 'times'}`}${makeable ? ', you have everything' : `, missing ${missing}`}`}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
    >
      <TabbedRow
        tabColor={colors[visual.tone]}
        tab={<SymbolView name={visual.icon} size={22} tintColor={colors.onRecipeTile} />}
        accessory={<SymbolView name="chevron.right" size={14} tintColor={colors.textMuted} />}
      >
        <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>
          {recipe.name}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          <InfoChip small label={`${recipe.minutes} min`} />
          <InfoChip small label={`${formatKcalGrouped(Math.round(per.kcal))} kcal`} />
          <InfoChip small tone="protein" label={`${Math.round(per.protein_g)}g P`} />
          {makeable ? null : <InfoChip small tone="missing" label={`Missing ${missing}`} />}
        </View>
      </TabbedRow>
    </Pressable>
  );
}
