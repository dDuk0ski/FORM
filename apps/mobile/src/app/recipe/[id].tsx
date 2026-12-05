import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, NumberStepper, SegmentedPill, type PillOption } from '@/components';
import { RoundBackButton } from '@/components/food';
import { usePantry } from '@/hooks/usePantry';
import { useCookRecipe, useRecipe } from '@/hooks/useRecipes';
import { defaultMeal, formatGrams, formatKcalGrouped } from '@/lib/nutrition';
import {
  cookErrorMessage,
  cookedMessage,
  matchRecipe,
  pantryStock,
  servingsLabel,
  shortFoodName,
} from '@/lib/recipes';
import { useTheme } from '@/theme';

type Tab = 'ingredients' | 'steps';

const TABS: PillOption<Tab>[] = [
  { value: 'ingredients', label: 'Ingredients' },
  { value: 'steps', label: 'Steps' },
];

export default function RecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing, radii, typography } = useTheme();
  const { recipe, isPending, error } = useRecipe(id);
  const pantry = usePantry();
  const cook = useCookRecipe();
  // Defaults to the recipe's own batch size once it loads.
  const [madeChoice, setMade] = useState<number | null>(null);
  const [eatenChoice, setEaten] = useState(1);
  const [tab, setTab] = useState<Tab>('ingredients');
  const made = madeChoice ?? recipe?.servings ?? 1;
  const eaten = Math.min(eatenChoice, made);

  // The whole batch leaves the pantry, so the check is against servings made.
  const match = useMemo(
    () => (recipe ? matchRecipe(recipe, pantryStock(pantry.data ?? []), made) : null),
    [recipe, pantry.data, made],
  );

  if (isPending) {
    return <ActivityIndicator accessibilityLabel="Loading recipe" style={{ marginTop: 80 }} />;
  }
  if (error || !recipe || !match) {
    return (
      <SafeAreaView style={{ flex: 1, padding: spacing.lg, gap: spacing.md }}>
        <RoundBackButton onPress={() => router.back()} />
        <Text style={[typography.body, { color: colors.danger }]}>
          {error?.message ?? 'That recipe could not be found.'}
        </Text>
      </SafeAreaView>
    );
  }

  const missing = match.total - match.haveCount;
  const per = recipe.per_serving;

  const logIt = () =>
    cook.mutate(
      { recipe_id: recipe.id, servings_made: made, servings_eaten: eaten, meal: defaultMeal() },
      {
        onSuccess: () => {
          Alert.alert('Logged', cookedMessage(recipe.name, made, eaten));
          router.back();
        },
        onError: (e) => Alert.alert('Not logged', cookErrorMessage(e)),
      },
    );

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.headerRecipes }}>
      <View
        style={{ width: '90%', alignSelf: 'center', gap: spacing.sm, marginBottom: spacing.lg }}
      >
        <RoundBackButton onPress={() => router.back()} />
        <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
          {recipe.name}
        </Text>
        <Text style={[typography.label, { color: colors.textSecondary }]}>
          {recipe.minutes} min · makes {recipe.servings}
        </Text>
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
          <View style={{ gap: spacing.xs }}>
            <Text style={[typography.label, { color: colors.textMuted }]}>Per serving</Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Macro label="kcal" value={formatKcalGrouped(per.kcal)} />
              <Macro label="protein" value={`${Math.round(per.protein_g)} g`} />
              <Macro label="carbs" value={`${Math.round(per.carb_g)} g`} />
              <Macro label="fat" value={`${Math.round(per.fat_g)} g`} />
            </View>
          </View>

          <View style={{ gap: spacing.md }}>
            <NumberStepper
              label="Servings to make"
              value={made}
              onChange={setMade}
              min={1}
              max={recipe.servings * 3}
            />
            <NumberStepper
              label="Eating now"
              value={eaten}
              onChange={setEaten}
              min={0}
              max={made}
            />
          </View>
          {made > eaten ? (
            <Text style={[typography.label, { color: colors.textMuted }]}>
              {servingsLabel(made - eaten)} go to your pantry as leftovers.
            </Text>
          ) : null}

          <SegmentedPill
            options={TABS}
            selected={tab}
            onSelect={setTab}
            accessibilityLabel="Recipe details"
            height={44}
          />

          {tab === 'ingredients' ? (
            <View style={{ gap: spacing.sm }}>
              <Text
                style={[
                  typography.label,
                  { color: missing === 0 ? colors.link : colors.textMuted },
                ]}
              >
                {missing === 0
                  ? 'You have everything for this.'
                  : `You're missing ${missing} of ${match.total} ingredients.`}
              </Text>
              {match.ingredients.map((status) => (
                <View
                  key={status.ingredient.id}
                  accessibilityLabel={`${shortFoodName(status.ingredient.food_name)}, ${formatGrams(status.needed)} grams, ${status.enough ? 'in your pantry' : 'missing'}`}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    paddingVertical: spacing.sm,
                    borderBottomWidth: 1,
                    borderBottomColor: colors.cardBorder,
                  }}
                >
                  <SymbolView
                    name={status.enough ? 'checkmark.circle.fill' : 'circle'}
                    tintColor={status.enough ? colors.link : colors.chipBorder}
                    size={20}
                  />
                  <Text style={[typography.body, { flex: 1, color: colors.text }]}>
                    {shortFoodName(status.ingredient.food_name)}
                  </Text>
                  <Text style={[typography.label, { color: colors.textSecondary }]}>
                    {formatGrams(status.needed)} g
                  </Text>
                </View>
              ))}
              {recipe.staples.length > 0 ? (
                <View style={{ gap: spacing.xs, marginTop: spacing.sm }}>
                  <Text style={[typography.label, { color: colors.textMuted }]}>
                    From the cupboard (not tracked)
                  </Text>
                  <Text style={[typography.label, { color: colors.textSecondary }]}>
                    {recipe.staples.join(' · ')}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : (
            <View style={{ gap: spacing.md }}>
              {recipe.steps.map((step, index) => (
                <View key={index} style={{ flexDirection: 'row', gap: spacing.md }}>
                  <Text style={[typography.label, { color: colors.textMuted, fontWeight: '700' }]}>
                    {String(index + 1).padStart(2, '0')}
                  </Text>
                  <View style={{ flex: 1, gap: spacing.xs / 2 }}>
                    <Text style={[typography.body, { color: colors.text }]}>{step.text}</Text>
                    {step.minutes ? (
                      <Text style={[typography.caption, { color: colors.textMuted }]}>
                        {step.minutes} min
                      </Text>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          )}

          {recipe.source_name ? (
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              Recipe from {recipe.source_name} via USDA MyPlate Kitchen.
            </Text>
          ) : null}

          <View style={{ gap: spacing.sm }}>
            <Button
              title="Start cooking"
              variant="soft"
              onPress={() =>
                router.push({
                  pathname: '/cooking/[id]',
                  params: { id: recipe.id, made: String(made) },
                })
              }
            />
            <Button
              title={
                match.makeable
                  ? `Already cooked it · log ${servingsLabel(eaten)}`
                  : 'Add the missing ingredients to cook this'
              }
              variant="softOutline"
              disabled={!match.makeable || cook.isPending}
              onPress={logIt}
            />
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

function Macro({ label, value }: { label: string; value: string }) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        paddingVertical: spacing.sm,
        borderRadius: radii.md,
        backgroundColor: colors.surfaceAlt,
        borderWidth: 1,
        borderColor: colors.cardBorder,
      }}
    >
      <Text style={[typography.heading, { color: colors.text, fontWeight: '700' }]}>{value}</Text>
      <Text style={[typography.caption, { color: colors.textMuted }]}>{label}</Text>
    </View>
  );
}
