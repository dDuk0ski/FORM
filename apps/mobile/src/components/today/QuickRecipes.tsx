import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { FadeIn } from 'react-native-reanimated';

import { InfoChip, RecipeCircle } from '@/components/cook/RecipeBits';
import { PressableScale } from '@/components/motion';
import { haptics } from '@/lib/haptics';
import { formatKcalGrouped } from '@/lib/nutrition';
import { recipeVisual, rotate } from '@/lib/quickRecipe';
import type { QuickRecipe } from '@/lib/today';
import { useTheme } from '@/theme';

/**
 * The recipe half of "What to eat next" on Today: one recipe the pantry covers that fits the
 * calories left, with a refresh button to show the next one. Tapping it opens the Quick Recipe
 * sheet with all the picks.
 */
export function QuickRecipes({ picks, kcalLeft }: { picks: QuickRecipe[]; kcalLeft: number }) {
  const { colors, spacing, radii, typography } = useTheme();
  const [offset, setOffset] = useState(0);
  const top = rotate(picks, offset)[0];
  const kcalText = formatKcalGrouped(Math.max(0, Math.round(kcalLeft)));

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text style={[typography.label, { flex: 1, color: colors.textSecondary, fontWeight: '700' }]}>
          Cook something
        </Text>
        {picks.length > 1 ? (
          <Pressable
            onPress={() => {
              haptics.select();
              setOffset((value) => value + 1);
            }}
            accessibilityRole="button"
            accessibilityLabel="Show another recipe"
            hitSlop={10}
          >
            <SymbolView name="arrow.triangle.2.circlepath" size={16} tintColor={colors.link} />
          </Pressable>
        ) : null}
      </View>
      {top ? (
        <PressableScale
          key={top.recipe.id}
          onPress={() => router.push({ pathname: '/quick-recipe', params: { id: top.recipe.id } })}
          accessibilityRole="button"
          accessibilityLabel={`${top.recipe.name}, ${top.recipe.minutes} minutes, ${Math.round(top.kcal)} kcal, ${Math.round(top.proteinG)} grams protein per serving`}
          accessibilityHint="Opens quick recipes"
          entering={FadeIn.duration(220)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            padding: spacing.md,
            borderRadius: radii.xlSoft,
            borderWidth: 1,
            borderColor: colors.cardBorder,
            backgroundColor: colors.surface,
          }}
        >
          <RecipeCircle visual={recipeVisual(top.recipe)} size={56} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>
              {top.recipe.name}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              <InfoChip small icon="clock" label={`${top.recipe.minutes} min`} />
              <InfoChip small label={`${formatKcalGrouped(Math.round(top.kcal))} kcal`} />
              <InfoChip small tone="protein" label={`${Math.round(top.proteinG)} g P`} />
            </View>
          </View>
          <SymbolView name="chevron.right" size={14} tintColor={colors.textMuted} />
        </PressableScale>
      ) : (
        <Pressable
          onPress={() => router.push('/cook')}
          accessibilityRole="button"
          style={({ pressed }) => ({
            padding: spacing.md,
            borderRadius: radii.xlSoft,
            borderWidth: 1,
            borderColor: colors.cardBorder,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Text style={[typography.body, { color: colors.textMuted }]}>
            Nothing in your pantry makes a full recipe under {kcalText} kcal.{' '}
            <Text style={{ color: colors.link, fontWeight: '600' }}>Browse recipes</Text>
          </Text>
        </Pressable>
      )}
    </View>
  );
}
