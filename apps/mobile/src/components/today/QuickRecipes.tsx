import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';

import { formatKcalGrouped } from '@/lib/nutrition';
import type { QuickRecipe } from '@/lib/today';
import { useTheme } from '@/theme';

/** Recipes the pantry covers that fit the calories left; each opens its recipe screen. */
export function QuickRecipes({ picks, kcalLeft }: { picks: QuickRecipe[]; kcalLeft: number }) {
  const { colors, spacing, radii, typography } = useTheme();
  if (picks.length === 0) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      <View>
        <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
          Quick recipes
        </Text>
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          From your pantry, to fit your {formatKcalGrouped(Math.round(kcalLeft))} kcal left
        </Text>
      </View>
      {picks.map(({ recipe, kcal, proteinG }) => (
        <Pressable
          key={recipe.id}
          onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: recipe.id } })}
          accessibilityRole="button"
          accessibilityLabel={`${recipe.name}, ${Math.round(kcal)} kcal, ${Math.round(proteinG)} grams protein per serving`}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            padding: spacing.md,
            borderRadius: radii.lg,
            borderWidth: 1,
            borderColor: colors.cardBorder,
            backgroundColor: colors.surface,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[typography.label, { color: colors.text }]}>{recipe.name}</Text>
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              {recipe.minutes} min · {formatKcalGrouped(Math.round(kcal))} kcal ·{' '}
              {Math.round(proteinG)} g protein
            </Text>
          </View>
          <SymbolView name="chevron.right" size={14} tintColor={colors.textMuted} />
        </Pressable>
      ))}
    </View>
  );
}
