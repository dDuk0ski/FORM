import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, NumberStepper, ProgressBar } from '@/components';
import { RoundBackButton } from '@/components/food';
import { useCookingSession, useSaveCookingSession } from '@/hooks/useCookingSession';
import { usePantry } from '@/hooks/usePantry';
import { useCookRecipe, useRecipe } from '@/hooks/useRecipes';
import { nowUtcIso } from '@/lib/dates';
import { defaultMeal } from '@/lib/nutrition';
import {
  cookErrorMessage,
  cookedMessage,
  matchRecipe,
  pantryStock,
  servingsLabel,
} from '@/lib/recipes';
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

// Cooking mode: one step at a time, large text, a timer when the step has one. The place is
// saved on the device, so leaving keeps a "Cooking" bar on Today to come back to. Finishing
// asks how much is eaten now and logs the batch with log_cooked_recipe.
export default function CookingScreen() {
  const params = useLocalSearchParams<{ id: string; made?: string }>();
  const { colors, spacing, typography } = useTheme();
  const { recipe } = useRecipe(params.id);
  const pantry = usePantry();
  const cook = useCookRecipe();
  const session = useCookingSession();
  const save = useSaveCookingSession();

  // Resume a saved session for this recipe, otherwise start at step one.
  const saved = session.data?.recipe_id === params.id ? session.data : null;
  const [index, setIndex] = useState<number | null>(null);
  const [eatenChoice, setEaten] = useState(1);
  const step = index ?? saved?.step ?? 0;
  const made = Math.max(1, Number(params.made) || saved?.servings_made || recipe?.servings || 1);
  const eaten = Math.min(eatenChoice, made);
  const current = recipe?.steps[step];

  const makeable = useMemo(
    () => (recipe ? matchRecipe(recipe, pantryStock(pantry.data ?? []), made).makeable : false),
    [recipe, pantry.data, made],
  );

  const { mutate: saveSession } = save;
  useEffect(() => {
    if (!recipe || session.isPending) return;
    saveSession({
      recipe_id: recipe.id,
      recipe_name: recipe.name,
      step,
      steps_total: recipe.steps.length,
      servings_made: made,
      started_at: saved?.started_at ?? nowUtcIso(),
    });
    // saved.started_at only seeds the first save; it must not re-trigger it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipe, step, made, session.isPending, saveSession]);

  if (!recipe || !current) {
    return (
      <SafeAreaView style={{ flex: 1, padding: spacing.lg }}>
        <RoundBackButton onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  const last = step === recipe.steps.length - 1;

  const finish = () =>
    cook.mutate(
      { recipe_id: recipe.id, servings_made: made, servings_eaten: eaten, meal: defaultMeal() },
      {
        onSuccess: () => {
          saveSession(null);
          Alert.alert('Enjoy!', cookedMessage(recipe.name, made, eaten));
          router.dismissTo('/cook');
        },
        onError: (e) => Alert.alert('Not logged', cookErrorMessage(e)),
      },
    );

  const stop = () =>
    Alert.alert('Stop cooking?', 'Nothing is logged and your pantry is left as it is.', [
      { text: 'Keep cooking', style: 'cancel' },
      {
        text: 'Stop',
        style: 'destructive',
        onPress: () => {
          saveSession(null);
          router.back();
        },
      },
    ]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.headerHome }}>
      <View style={{ flex: 1, width: '90%', alignSelf: 'center', gap: spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <RoundBackButton
            onPress={() => router.back()}
            accessibilityLabel="Leave cooking mode, keeping your place"
          />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={[typography.label, { color: colors.textSecondary }]}>
              {recipe.name}
            </Text>
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              Step {step + 1} of {recipe.steps.length} · {servingsLabel(made)}
            </Text>
          </View>
          <Pressable onPress={stop} accessibilityRole="button" hitSlop={12}>
            <Text style={[typography.label, { color: colors.danger }]}>Stop</Text>
          </Pressable>
        </View>

        <ProgressBar
          tone="calories"
          fraction={(step + 1) / recipe.steps.length}
          accessibilityLabel={`Step ${step + 1} of ${recipe.steps.length}`}
        />

        <ScrollView contentContainerStyle={{ gap: spacing.lg }}>
          {step > 0 ? (
            <Text numberOfLines={2} style={[typography.body, { color: colors.textMuted }]}>
              {recipe.steps[step - 1]!.text}
            </Text>
          ) : null}

          <Text
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
            style={{ fontSize: 32, lineHeight: 40, fontWeight: '800', color: colors.text }}
          >
            {current.text}
          </Text>

          {!last ? (
            <Text numberOfLines={2} style={[typography.body, { color: colors.textMuted }]}>
              Next: {recipe.steps[step + 1]!.text}
            </Text>
          ) : null}

          {current.minutes ? <StepTimer key={step} minutes={current.minutes} /> : null}

          {last && makeable ? (
            <View style={{ gap: spacing.sm }}>
              <NumberStepper
                label="Eating now"
                value={eaten}
                onChange={setEaten}
                min={0}
                max={made}
              />
              {made > eaten ? (
                <Text style={[typography.label, { color: colors.textMuted }]}>
                  {servingsLabel(made - eaten)} go to your pantry as leftovers.
                </Text>
              ) : null}
            </View>
          ) : null}
          {last && !makeable ? (
            <Text style={[typography.label, { color: colors.warning }]}>
              Your pantry does not cover this batch, so finishing will not log it.
            </Text>
          ) : null}
        </ScrollView>

        <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg }}>
          {step > 0 ? (
            <View style={{ flex: 1 }}>
              <Button title="Back" variant="softOutline" onPress={() => setIndex(step - 1)} />
            </View>
          ) : null}
          <View style={{ flex: 2 }}>
            {!last ? (
              <Button title="Next step" variant="soft" onPress={() => setIndex(step + 1)} />
            ) : makeable ? (
              <Button
                variant="soft"
                title={eaten > 0 ? `Done · log ${servingsLabel(eaten)}` : 'Done · all leftovers'}
                disabled={cook.isPending}
                onPress={finish}
              />
            ) : (
              <Button
                variant="soft"
                title="Done"
                onPress={() => {
                  saveSession(null);
                  router.back();
                }}
              />
            )}
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}
