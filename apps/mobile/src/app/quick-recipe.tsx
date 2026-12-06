import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition, ZoomIn } from 'react-native-reanimated';

import { Button } from '@/components';
import { InfoChip, RecipeCircle } from '@/components/cook/RecipeBits';
import { PressableScale } from '@/components/motion';
import { QUICK_RECIPE_LIMIT, useQuickRecipes } from '@/hooks/useQuickRecipes';
import { haptics } from '@/lib/haptics';
import { formatKcalGrouped } from '@/lib/nutrition';
import { recipeVisual } from '@/lib/quickRecipe';
import { useTheme } from '@/theme';

const BIG = 150;
const SMALL = 96;
const OVERLAP = 18;
const COLLAPSED_STEPS = 2;

// The "quick meal" frame: a sheet over Today with up to three recipes the pantry covers that
// fit the calories left. The middle one is picked; tap a side one to pick it. "Cook selected
// meal" goes straight to cooking mode; the name opens the full recipe.
export default function QuickRecipeSheet() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { colors, spacing, radii, typography } = useTheme();
  const { picks, kcalLeft, isPending } = useQuickRecipes();
  const [chosen, setChosen] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  if (isPending) {
    return <ActivityIndicator accessibilityLabel="Loading recipes" style={{ marginTop: 80 }} />;
  }
  if (picks.length === 0) {
    return (
      <View style={{ padding: spacing.xl, gap: spacing.md }}>
        <Text style={[typography.heading, { color: colors.text, fontWeight: '700' }]}>
          Quick Recipe
        </Text>
        <Text style={[typography.body, { color: colors.textMuted }]}>
          Nothing in your pantry makes a full recipe
          {kcalLeft !== null ? ` under ${formatKcalGrouped(Math.round(kcalLeft))} kcal` : ''} right
          now.
        </Text>
      </View>
    );
  }

  const selectedId = chosen ?? id ?? picks[0]!.recipe.id;
  const index = Math.max(
    0,
    picks.findIndex((pick) => pick.recipe.id === selectedId),
  );
  const pick = picks[index]!;
  const { recipe } = pick;
  const left = picks.length > 2 ? picks[(index + picks.length - 1) % picks.length] : undefined;
  const right = picks.length > 1 ? picks[(index + 1) % picks.length] : undefined;
  const steps = expanded ? recipe.steps : recipe.steps.slice(0, COLLAPSED_STEPS);

  const choose = (next: string) => {
    haptics.select();
    setChosen(next);
    setExpanded(false);
  };

  return (
    <ScrollView
      contentContainerStyle={{
        width: '90%',
        alignSelf: 'center',
        paddingTop: spacing.xl,
        paddingBottom: spacing.xl,
        gap: spacing.lg,
      }}
    >
      <Text
        accessibilityRole="header"
        style={[typography.heading, { color: colors.text, fontWeight: '700' }]}
      >
        Quick Recipe
      </Text>

      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={`${picks.length} of up to ${QUICK_RECIPE_LIMIT} recipes`}
        style={{ height: BIG, alignItems: 'center', justifyContent: 'center' }}
      >
        {left ? (
          <SideCircle
            key={`left-${left.recipe.id}`}
            pick={left.recipe}
            onPress={() => choose(left.recipe.id)}
            side="left"
          />
        ) : null}
        {right ? (
          <SideCircle
            key={`right-${right.recipe.id}`}
            pick={right.recipe}
            onPress={() => choose(right.recipe.id)}
            side="right"
          />
        ) : null}
        {/* the picked recipe pops in, the old one is replaced rather than slid */}
        <Animated.View
          key={recipe.id}
          entering={ZoomIn.springify().damping(14).stiffness(180)}
          accessible
          accessibilityRole="radio"
          accessibilityState={{ selected: true }}
          accessibilityLabel={recipe.name}
        >
          <RecipeCircle visual={recipeVisual(recipe)} size={BIG} selected />
        </Animated.View>
      </View>

      <Animated.View key={`name-${recipe.id}`} entering={FadeInDown.duration(260)}>
        <Pressable
          // Replace, not push: the recipe screen is a full page, not a sheet on top of this one.
          onPress={() => router.replace({ pathname: '/recipe/[id]', params: { id: recipe.id } })}
          accessibilityRole="button"
          accessibilityHint="Opens the full recipe"
          style={{ alignItems: 'center', gap: spacing.sm }}
        >
          <Text
            style={[typography.title, { color: colors.text, fontSize: 24, textAlign: 'center' }]}
          >
            {recipe.name}
          </Text>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <InfoChip label={`${recipe.minutes} min`} />
            <InfoChip label={`${formatKcalGrouped(Math.round(pick.kcal))} kcal`} />
            <InfoChip label={`${Math.round(pick.proteinG)} g P`} tone="protein" />
          </View>
        </Pressable>
      </Animated.View>

      <Animated.View
        key={`steps-${recipe.id}`}
        entering={FadeIn.duration(300).delay(80)}
        layout={LinearTransition.springify().damping(20)}
        style={{
          gap: spacing.md,
          padding: spacing.lg,
          borderRadius: radii.xlSoft,
          backgroundColor: colors.primarySoft,
        }}
      >
        <View>
          <Text style={[typography.heading, { color: colors.text, fontWeight: '700' }]}>
            Recipe
          </Text>
          <Text style={[typography.label, { color: colors.textSecondary }]}>
            {recipe.steps.length} steps · makes {recipe.servings}
          </Text>
        </View>
        {steps.map((step, stepIndex) => {
          const faded = !expanded && stepIndex > 0;
          return (
            <View key={stepIndex} style={{ gap: 2, opacity: faded ? 0.4 : 1 }}>
              <Text style={[typography.caption, { color: colors.textMuted, fontWeight: '700' }]}>
                {String(stepIndex + 1).padStart(2, '0')}
              </Text>
              <Text
                numberOfLines={expanded ? undefined : 2}
                style={[
                  typography.body,
                  { color: colors.text, fontWeight: stepIndex === 0 ? '700' : '500' },
                ]}
              >
                {step.text}
              </Text>
            </View>
          );
        })}
        {recipe.steps.length > COLLAPSED_STEPS ? (
          <Pressable
            onPress={() => setExpanded((open) => !open)}
            accessibilityRole="button"
            accessibilityLabel={expanded ? 'Show fewer steps' : 'Show all steps'}
            style={{
              alignSelf: 'flex-end',
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <SymbolView
              name={expanded ? 'chevron.up' : 'chevron.down'}
              size={14}
              weight="bold"
              tintColor={colors.text}
            />
          </Pressable>
        ) : null}
      </Animated.View>

      <Button
        title="Cook Selected Meal"
        variant="soft"
        onPress={() =>
          router.replace({
            pathname: '/cooking/[id]',
            params: { id: recipe.id, made: String(recipe.servings) },
          })
        }
      />
    </ScrollView>
  );
}

function SideCircle({
  pick,
  onPress,
  side,
}: {
  pick: { id: string; name: string };
  onPress: () => void;
  side: 'left' | 'right';
}) {
  return (
    <PressableScale
      entering={FadeIn.duration(220)}
      scale={0.92}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: false }}
      accessibilityLabel={pick.name}
      style={{
        position: 'absolute',
        top: (BIG - SMALL) / 2,
        // The inner edge tucks OVERLAP points under the big circle in the middle.
        ...(side === 'left'
          ? { right: '50%', marginRight: BIG / 2 - OVERLAP }
          : { left: '50%', marginLeft: BIG / 2 - OVERLAP }),
      }}
    >
      <RecipeCircle visual={recipeVisual(pick)} size={SMALL} />
    </PressableScale>
  );
}
