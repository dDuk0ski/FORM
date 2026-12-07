import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, SegmentedPill, type PillOption } from '@/components';
import { StepLyrics } from '@/components/cook';
import { InfoChip } from '@/components/cook/RecipeBits';
import { RoundBackButton } from '@/components/food';
import { usePantry } from '@/hooks/usePantry';
import { useRecipe } from '@/hooks/useRecipes';
import { useShoppingList, useUpdateShoppingList } from '@/hooks/useShoppingList';
import { useToday } from '@/hooks/useToday';
import { formatKcalGrouped } from '@/lib/nutrition';
import { fitsYourDay, recipeVisual } from '@/lib/quickRecipe';
import { haptics } from '@/lib/haptics';
import { matchRecipe, pantryStock, shortFoodName, type IngredientStatus } from '@/lib/recipes';
import { isOnList } from '@/lib/shoppingList';
import { useTheme, type ColorTokens } from '@/theme';
import { DURATION, EASE_OUT, enterUp } from '@/lib/motion';

type Tab = 'ingredients' | 'steps';

const TABS: PillOption<Tab>[] = [
  { value: 'ingredients', label: 'Ingredients' },
  { value: 'steps', label: 'Steps' },
];

// The "Recipe view" frame: what one serving does to the day, what the pantry has for the batch,
// and the steps. One choice here, how many servings to cook; "Start cooking" opens cooking
// mode, which asks how many are eaten at the end and logs the rest as leftovers.
export default function RecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing, radii, typography } = useTheme();
  const { recipe, isPending, error } = useRecipe(id);
  const pantry = usePantry();
  const today = useToday();
  const shopping = useShoppingList();
  const { mutate: updateList } = useUpdateShoppingList();
  const list = shopping.data ?? [];
  // The batch defaults to the recipe's own size once it loads.
  const [batchChoice, setBatch] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>('ingredients');
  const made = batchChoice ?? recipe?.servings ?? 1;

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
  const missing = match.total - match.haveCount;
  const visual = recipeVisual(recipe);
  const remaining = today.data?.remaining;
  const missingItems = match.ingredients.filter((status) => !status.enough);
  const unlisted = missingItems.filter((status) => !isOnList(list, status.ingredient.food_id));
  const allListed = unlisted.length === 0;
  const listItem = (status: IngredientStatus) => ({
    name: shortFoodName(status.ingredient.food_name),
    food_id: status.ingredient.food_id,
    grams: status.needed - status.have,
    recipe_name: recipe.name,
  });
  const toggleListed = (status: IngredientStatus) => {
    haptics.select();
    updateList({ type: 'toggleFood', item: listItem(status) });
  };
  const addAllMissing = () => {
    haptics.select();
    updateList({ type: 'addMany', items: unlisted.map(listItem) });
  };
  const startCooking = () =>
    router.push({ pathname: '/cooking/[id]', params: { id: recipe.id, made: String(made) } });

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.headerRecipes }}>
      <View style={{ width: '90%', alignSelf: 'center', height: 150 }}>
        <RoundBackButton onPress={() => router.back()} />
        {/* the tapped recipe's circle grows into the header (a stand-in for a true shared
            element transition, which needs a native feature flag) */}
        <Animated.View
          entering={ZoomIn.duration(DURATION.slow).easing(EASE_OUT)}
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
          style={{ position: 'absolute', top: 24, left: 0, right: 0, alignItems: 'center' }}
        >
          <SymbolView name={visual.icon} size={72} tintColor={colors.recipeHero} />
        </Animated.View>
      </View>

      <Animated.View
        entering={enterUp(60)}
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
            {remaining ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                <SymbolView name="sparkle" size={13} tintColor={colors.onBriefChipNutrient} />
                <Text style={[typography.label, { flex: 1, color: colors.textSecondary }]}>
                  {fitsYourDay(per.kcal, per.protein_g, remaining)}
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
                  Cook {made} {made === 1 ? 'serving' : 'servings'}
                  {made > 1 ? ' · what you don\'t eat becomes leftovers' : ''}
                </Text>
                <MiniStepper
                  value={made}
                  min={1}
                  max={recipe.servings * 3}
                  onChange={setBatch}
                  label="Servings to cook"
                  compact
                />
              </View>
              {match.ingredients.map((status) => {
                const name = shortFoodName(status.ingredient.food_name);
                const listed = !status.enough && isOnList(list, status.ingredient.food_id);
                return (
                  <View
                    key={status.ingredient.id}
                    accessible={status.enough}
                    accessibilityLabel={`${name}, ${Math.round(status.needed)} grams, in your pantry`}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.md,
                      paddingVertical: spacing.md - 2,
                      borderBottomWidth: 1,
                      borderBottomColor: colors.cardBorder,
                    }}
                  >
                    {status.enough ? (
                      <SymbolView name="checkmark.circle.fill" tintColor={colors.foodTabSage} size={22} />
                    ) : (
                      // missing: tap the plus to put it on the shopping list, it turns into a bag
                      <Pressable
                        onPress={() => toggleListed(status)}
                        hitSlop={10}
                        accessibilityRole="button"
                        accessibilityLabel={
                          listed
                            ? `${name}, on your shopping list. Tap to remove`
                            : `${name}, ${Math.round(status.needed)} grams, not in your pantry. Add to shopping list`
                        }
                      >
                        <Animated.View
                          key={listed ? 'bag' : 'plus'}
                          entering={ZoomIn.duration(DURATION.base).easing(EASE_OUT)}
                          style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}
                        >
                          <SymbolView
                            name={listed ? 'bag.fill' : 'plus.circle'}
                            tintColor={colors.missingIngredient}
                            size={listed ? 19 : 22}
                          />
                        </Animated.View>
                      </Pressable>
                    )}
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
                        {name}
                      </Text>
                      {status.enough ? null : (
                        <InfoChip small tone="missing" label={listed ? 'On your list' : 'Not in pantry'} />
                      )}
                    </View>
                    <Text style={[typography.label, { color: colors.textSecondary }]}>
                      {Math.round(status.needed)} g
                    </Text>
                  </View>
                );
              })}
              {recipe.staples.length > 0 ? (
                <Text
                  style={[typography.label, { color: colors.textMuted, marginTop: spacing.md }]}
                >
                  From the cupboard: {recipe.staples.join(' · ')}
                </Text>
              ) : null}
            </View>
          ) : (
            <StepLyrics steps={recipe.steps} background={colors.headerRecipes} />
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
          {match.makeable ? (
            <Button
              title={`Start cooking · ${made} ${made === 1 ? 'serving' : 'servings'}`}
              variant="soft"
              onPress={startCooking}
            />
          ) : (
            // a dead end before; now it puts what's missing on the shopping list
            allListed ? (
              <Button
                title="View shopping list"
                variant="softOutline"
                onPress={() => router.push('/shopping-list')}
              />
            ) : (
              <Button
                title={`Add ${unlisted.length} missing to shopping list`}
                variant="softOutline"
                onPress={addAllMissing}
              />
            )
          )}
        </View>
      </Animated.View>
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
