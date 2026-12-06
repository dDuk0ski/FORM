import { SymbolView } from 'expo-symbols';
import { Text, View } from 'react-native';

import { GapCloserCard } from '@/components/food';
import { formatGrams, formatKcalGrouped } from '@/lib/nutrition';
import type { QuickRecipe } from '@/lib/today';
import { useTheme } from '@/theme';
import type { Macros } from '@/types/api';

import { QuickRecipes } from './QuickRecipes';

/**
 * One answer to "what should I eat?" on Today: what is left, then the best recipe the pantry
 * covers, then quick pantry combinations from the gap closer for when cooking is too much.
 */
export function WhatToEatNext({ picks, remaining }: { picks: QuickRecipe[]; remaining: Macros }) {
  const { colors, spacing, typography } = useTheme();
  return (
    <View style={{ gap: spacing.lg }}>
      <View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
            What to eat next
          </Text>
          <SymbolView name="sparkle" size={15} tintColor={colors.onBriefChipNutrient} />
        </View>
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          {formatKcalGrouped(Math.max(0, Math.round(remaining.kcal)))} kcal and{' '}
          {formatGrams(Math.max(0, remaining.protein_g))} g protein left today
        </Text>
      </View>
      <QuickRecipes picks={picks} kcalLeft={remaining.kcal} />
      <GapCloserCard remaining={remaining} />
    </View>
  );
}
