import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, SegmentedPill, type PillOption } from '@/components';
import { InfoChip, UndoToast } from '@/components/cook/RecipeBits';
import { RoundBackButton } from '@/components/food';
import { usePantry } from '@/hooks/usePantry';
import { useCookRecipe, useRecipe, useUndoCook } from '@/hooks/useRecipes';
import { useToday } from '@/hooks/useToday';
import { defaultMeal, formatKcalGrouped, mealLabel } from '@/lib/nutrition';
import { fitsYourDay, recipeVisual } from '@/lib/quickRecipe';
import { cookErrorMessage, matchRecipe, pantryStock, shortFoodName } from '@/lib/recipes';
import { useTheme, type ColorTokens } from '@/theme';
import type { MealType } from '@/types/food';

type Tab = 'ingredients' | 'steps';

const TABS: PillOption<Tab>[] = [
  { value: 'ingredients', label: 'Ingredients' },
  { value: 'steps', label: 'Steps' },
];

type Added = { logId: string; meal: MealType; kcal: number; kcalLeft: number | null };

// The "Recipe view" frame: what one serving does to the day, what the pantry has, the steps,
// and "Eat this", which cooks the batch (log_cooked_recipe: the pantry pays for the whole
// batch, the servings not eaten become leftovers) and logs the servings eaten. Right after,
// "Added to Dinner · Undo" can take it back (undo_cooked_recipe).
export default function RecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing, radii, typography } = useTheme();
  const { recipe, isPending, error } = useRecipe(id);
  const pantry = usePantry();
  const today = useToday();
  const cook = useCookRecipe();
  const undo = useUndoCook();
  // The batch defaults to the recipe's own size once it loads.
  const [batchChoice, setBatch] = useState<number | null>(null);
  const [eaten, setEaten] = useState(1);
  const [tab, setTab] = useState<Tab>('ingredients');
  const [added, setAdded] = useState<Added | null>(null);
  const made = Math.max(batchChoice ?? recipe?.servings ?? 1, eaten);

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

  const per = recipe.per_serving;
  const kcal = Math.round(per.kcal * eaten);
  const missing = match.total - match.haveCount;
  const visual = recipeVisual(recipe);
  const remaining = today.data?.remaining;

  const eat = () => {
    const meal = defaultMeal();
    cook.mutate(
      { recipe_id: recipe.id, servings_made: made, servings_eaten: eaten, meal },
      {
        onSuccess: (logId) =>
          setAdded({
            logId,
            meal,
            kcal,
            kcalLeft: remaining ? Math.max(0, Math.round(remaining.kcal - kcal)) : null,
          }),
        onError: (e) => Alert.alert('Not logged', cookErrorMessage(e)),
      },
    );
  };

  const takeBack = () => {
    if (!added) return;
    undo.mutate(added.logId, {
      onSuccess: () => setAdded(null),
      onError: (e) => Alert.alert('Not undone', e.message),
    });
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.headerRecipes }}>
      <View style={{ width: '90%', alignSelf: 'center', height: 150 }}>
        <RoundBackButton onPress={() => router.back()} />
        <View
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
          style={{ position: 'absolute', top: 24, left: 0, right: 0, alignItems: 'center' }}
        >
          <SymbolView name={visual.icon} size={72} tintColor={colors.recipeHero} />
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
          <View style={{ gap: spacing.sm }}>
            <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
              {recipe.name}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              <InfoChip icon="clock" label={`${recipe.minutes} min`} />
              <InfoChip icon="person.2" label={`Serves ${recipe.servings}`} />
              <InfoChip
                tone={missing === 0 ? 'pantry' : 'missing'}
                label={`${match.haveCount} of ${match.total} in pantry`}
              />
            </View>
          </View>

          <View style={{ gap: spacing.sm }}>
            <Text style={[typography.label, { color: colors.text, fontWeight: '700' }]}>
              Per serving
            </Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <MacroBox
                label="Calories"
                value={formatKcalGrouped(Math.round(per.kcal))}
                tone="text"
              />
              <MacroBox
                label="Protein"
                value={`${Math.round(per.protein_g)} g`}
                tone="macroValueProtein"
              />
              <MacroBox
                label="Carbs"
                value={`${Math.round(per.carb_g)} g`}
                tone="macroValueCarbs"
              />
              <MacroBox label="Fats" value={`${Math.round(per.fat_g)} g`} tone="macroValueFat" />
            </View>
            {remaining && !added ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                <SymbolView name="sparkle" size={13} tintColor={colors.onBriefChipNutrient} />
                <Text style={[typography.label, { flex: 1, color: colors.textSecondary }]}>
                  {fitsYourDay(per.kcal * eaten, per.protein_g * eaten, remaining)}
                </Text>
              </View>
            ) : null}
          </View>

          <SegmentedPill
            options={TABS}
            selected={tab}
            onSelect={setTab}
            accessibilityLabel="Recipe details"
            height={44}
          />

          {tab === 'ingredients' ? (
            <View>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingBottom: spacing.sm,
                }}
              >
                <Text style={[typography.label, { flex: 1, color: colors.textMuted }]}>
                  For {made} {made === 1 ? 'serving' : 'servings'}
                  {made > eaten ? ` · ${made - eaten} to leftovers` : ''}
                </Text>
                <MiniStepper
                  value={made}
                  min={eaten}
                  max={recipe.servings * 3}
                  onChange={setBatch}
                  label="Servings to cook"
                  compact
                  disabled={added !== null}
                />
              </View>
              {match.ingredients.map((status) => (
                <View
                  key={status.ingredient.id}
                  accessible
                  accessibilityLabel={`${shortFoodName(status.ingredient.food_name)}, ${Math.round(status.needed)} grams, ${status.enough ? 'in your pantry' : 'not in your pantry'}`}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    paddingVertical: spacing.md - 2,
                    borderBottomWidth: 1,
                    borderBottomColor: colors.cardBorder,
                  }}
                >
                  <SymbolView
                    name={status.enough ? 'checkmark.circle.fill' : 'plus.circle'}
                    tintColor={status.enough ? colors.foodTabSage : colors.missingIngredient}
                    size={22}
                  />
                  <View
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: spacing.sm,
                    }}
                  >
                    <Text style={[typography.body, { color: colors.text, fontWeight: '600' }]}>
                      {shortFoodName(status.ingredient.food_name)}
                    </Text>
                    {status.enough ? null : <InfoChip small tone="missing" label="Not in pantry" />}
                  </View>
                  <Text style={[typography.label, { color: colors.textSecondary }]}>
                    {Math.round(status.needed)} g
                  </Text>
                </View>
              ))}
              {recipe.staples.length > 0 ? (
                <Text
                  style={[typography.label, { color: colors.textMuted, marginTop: spacing.md }]}
                >
                  From the cupboard: {recipe.staples.join(' · ')}
                </Text>
              ) : null}
            </View>
          ) : (
            <View
              style={{
                gap: spacing.md,
                padding: spacing.lg,
                borderRadius: radii.xlSoft,
                backgroundColor: colors.headerRecipes,
              }}
            >
              <Text style={[typography.heading, { color: colors.text, fontWeight: '700' }]}>
                {recipe.name}
              </Text>
              {recipe.steps.map((step, index) => (
                <View key={index} style={{ gap: 2 }}>
                  <Text
                    style={[typography.caption, { color: colors.textMuted, fontWeight: '700' }]}
                  >
                    {String(index + 1).padStart(2, '0')}
                    {step.minutes ? ` · ${step.minutes} min` : ''}
                  </Text>
                  <Text style={[typography.body, { color: colors.text, fontWeight: '600' }]}>
                    {step.text}
                  </Text>
                </View>
              ))}
              <Button
                title="Cook step by step"
                variant="softOutline"
                onPress={() =>
                  router.push({
                    pathname: '/cooking/[id]',
                    params: { id: recipe.id, made: String(made) },
                  })
                }
              />
            </View>
          )}

          {recipe.source_name ? (
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              Recipe from {recipe.source_name} via USDA MyPlate Kitchen.
            </Text>
          ) : null}
        </ScrollView>

        <View
          style={{
            width: '90%',
            alignSelf: 'center',
            gap: spacing.md,
            paddingTop: spacing.md,
            paddingBottom: spacing.xl,
          }}
        >
          {added ? (
            <UndoToast
              title={`Added to ${mealLabel(added.meal)}`}
              detail={
                added.kcalLeft === null
                  ? `${formatKcalGrouped(added.kcal)} kcal`
                  : `${formatKcalGrouped(added.kcal)} kcal · ${formatKcalGrouped(added.kcalLeft)} kcal left today`
              }
              onUndo={takeBack}
              undoing={undo.isPending}
            />
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <MiniStepper
              value={eaten}
              min={1}
              max={recipe.servings * 3}
              onChange={setEaten}
              label="Servings to eat"
              caption={eaten === 1 ? 'serving' : 'servings'}
              disabled={added !== null}
            />
            <View style={{ flex: 1 }}>
              {added ? (
                <Button
                  title={`Added +${formatKcalGrouped(added.kcal)} kcal`}
                  variant="soft"
                  disabled
                  onPress={() => undefined}
                />
              ) : match.makeable ? (
                <Button
                  title={`Eat This +${formatKcalGrouped(kcal)} kcal`}
                  variant="soft"
                  disabled={cook.isPending}
                  onPress={eat}
                />
              ) : (
                <Button
                  title={`Missing ${missing} ${missing === 1 ? 'ingredient' : 'ingredients'}`}
                  variant="softOutline"
                  disabled
                  onPress={() => undefined}
                />
              )}
            </View>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

function MacroBox({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: keyof ColorTokens;
}) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label} ${value}`}
      style={{
        flex: 1,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.sm,
        borderRadius: radii.lg,
        borderWidth: 1,
        borderColor: colors.chipBorder,
        backgroundColor: colors.surface,
      }}
    >
      <Text style={[typography.caption, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[typography.heading, { color: colors[tone], fontWeight: '700' }]}>{value}</Text>
    </View>
  );
}

/** The "− 1 serving +" pill at the bottom of the frame; `compact` for the batch size. */
function MiniStepper({
  value,
  min,
  max,
  onChange,
  label,
  caption,
  compact = false,
  disabled = false,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  label: string;
  caption?: string;
  compact?: boolean;
  disabled?: boolean;
}) {
  const { colors, spacing, radii, typography } = useTheme();
  const size = compact ? 26 : 30;
  const button = (sign: -1 | 1) => {
    const off = disabled || (sign < 0 ? value <= min : value >= max);
    return (
      <Pressable
        onPress={() => onChange(Math.min(max, Math.max(min, value + sign)))}
        disabled={off}
        accessibilityRole="button"
        accessibilityLabel={`${sign < 0 ? 'Fewer' : 'More'} ${label.toLowerCase()}`}
        hitSlop={6}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: sign < 0 ? 1 : 0,
          borderColor: colors.chipBorder,
          backgroundColor: sign < 0 ? colors.surface : colors.stepper,
          opacity: off ? 0.35 : 1,
        }}
      >
        <SymbolView
          name={sign < 0 ? 'minus' : 'plus'}
          size={compact ? 11 : 13}
          weight="bold"
          tintColor={sign < 0 ? colors.text : colors.stepperText}
        />
      </Pressable>
    );
  };
  return (
    <View
      accessibilityLabel={`${label}: ${value}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: compact ? spacing.sm : spacing.md,
        paddingVertical: compact ? 0 : spacing.sm,
        paddingHorizontal: compact ? 0 : spacing.md,
        borderRadius: radii.pill,
        borderWidth: compact ? 0 : 1,
        borderColor: colors.chipBorder,
      }}
    >
      {button(-1)}
      <View style={{ alignItems: 'center', minWidth: compact ? 18 : 44 }}>
        <Text
          style={[
            compact ? typography.label : typography.heading,
            { color: colors.text, fontWeight: '700' },
          ]}
        >
          {value}
        </Text>
        {caption ? (
          <Text style={[typography.caption, { color: colors.textMuted, marginTop: -2 }]}>
            {caption}
          </Text>
        ) : null}
      </View>
      {button(1)}
    </View>
  );
}
