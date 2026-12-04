import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, ProgressBar } from '@/components';
import { RoundBackButton } from '@/components/food';
import { usePantry } from '@/hooks/usePantry';
import { useCookRecipe, useRecipe } from '@/hooks/useRecipes';
import { defaultMeal } from '@/lib/nutrition';
import { cookErrorMessage, matchRecipe, pantryStock } from '@/lib/recipes';
import { useTheme } from '@/theme';

function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Counts down from `minutes` once started. Keyed by step, so it resets on every step. */
function StepTimer({ minutes }: { minutes: number }) {
  const { colors, spacing, radii, typography } = useTheme();
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (left === null || left <= 0) return;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  const running = left !== null && left > 0;
  const done = left === 0;
  return (
    <Pressable
      onPress={() => setLeft(running ? null : minutes * 60)}
      accessibilityRole="button"
      accessibilityLabel={
        running ? `Timer ${formatClock(left)} left. Tap to stop` : `Start a ${minutes} minute timer`
      }
      style={({ pressed }) => ({
        alignSelf: 'flex-start',
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
        borderRadius: radii.pill,
        backgroundColor: done ? colors.progressWarning : colors.stepper,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Text style={[typography.heading, { color: colors.stepperText, fontWeight: '700' }]}>
        {done ? 'Time’s up' : running ? formatClock(left) : `Start ${minutes} min timer`}
      </Text>
    </Pressable>
  );
}

// Cooking mode: one step at a time, large text, a timer when the step has one. Finishing logs
// the servings with cook_recipe, which also takes the ingredients out of the pantry.
export default function CookingScreen() {
  const params = useLocalSearchParams<{ id: string; servings?: string }>();
  const servings = Math.max(1, Number(params.servings) || 1);
  const { colors, spacing, typography } = useTheme();
  const { recipe } = useRecipe(params.id);
  const pantry = usePantry();
  const cook = useCookRecipe();
  const [index, setIndex] = useState(0);
  const step = recipe?.steps[index];

  const makeable = useMemo(
    () => (recipe ? matchRecipe(recipe, pantryStock(pantry.data ?? []), servings).makeable : false),
    [recipe, pantry.data, servings],
  );

  if (!recipe || !step) {
    return (
      <SafeAreaView style={{ flex: 1, padding: spacing.lg }}>
        <RoundBackButton onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  const last = index === recipe.steps.length - 1;
  const servingsLabel = servings === 1 ? '1 serving' : `${servings} servings`;

  const finish = () => {
    if (!makeable) {
      router.back();
      return;
    }
    cook.mutate(
      { recipe_id: recipe.id, servings, meal: defaultMeal() },
      {
        onSuccess: () => {
          Alert.alert(
            'Enjoy!',
            `${servingsLabel} of ${recipe.name} logged and taken out of your pantry.`,
          );
          router.dismissTo('/cook');
        },
        onError: (e) => Alert.alert('Not logged', cookErrorMessage(e)),
      },
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.headerHome }}>
      <View style={{ flex: 1, width: '90%', alignSelf: 'center', gap: spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <RoundBackButton onPress={() => router.back()} accessibilityLabel="Leave cooking mode" />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={[typography.label, { color: colors.textSecondary }]}>
              {recipe.name}
            </Text>
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              Step {index + 1} of {recipe.steps.length}
            </Text>
          </View>
        </View>

        <ProgressBar
          fraction={(index + 1) / recipe.steps.length}
          accessibilityLabel={`Step ${index + 1} of ${recipe.steps.length}`}
        />

        {index > 0 ? (
          <Text numberOfLines={2} style={[typography.body, { color: colors.textMuted }]}>
            {recipe.steps[index - 1]!.text}
          </Text>
        ) : null}

        <Text
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          style={{ fontSize: 32, lineHeight: 40, fontWeight: '800', color: colors.text }}
        >
          {step.text}
        </Text>

        {!last ? (
          <Text numberOfLines={2} style={[typography.body, { color: colors.textMuted }]}>
            Next: {recipe.steps[index + 1]!.text}
          </Text>
        ) : null}

        {step.minutes ? <StepTimer key={index} minutes={step.minutes} /> : null}

        <View style={{ flex: 1 }} />

        <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg }}>
          {index > 0 ? (
            <View style={{ flex: 1 }}>
              <Button title="Back" variant="softOutline" onPress={() => setIndex(index - 1)} />
            </View>
          ) : null}
          <View style={{ flex: 2 }}>
            {last ? (
              <Button
                title={makeable ? `Done · log ${servingsLabel}` : 'Done'}
                disabled={cook.isPending}
                onPress={finish}
              />
            ) : (
              <Button title="Next step" onPress={() => setIndex(index + 1)} />
            )}
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}
