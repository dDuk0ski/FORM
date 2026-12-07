import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { GapCloserCard } from '@/components/food';
import { haptics } from '@/lib/haptics';
import { formatKcalGrouped } from '@/lib/nutrition';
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
  // One refresh for the whole card: the next recipe and a fresh ask for pantry options.
  const [round, setRound] = useState(0);
  return (
    <View style={{ gap: spacing.lg }}>
      <View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text accessibilityRole="header" style={[typography.sectionTitle, { color: colors.text }]}>
            What to eat next
          </Text>
          <SymbolView name="sparkle" size={15} tintColor={colors.onBriefChipNutrient} />
          <View style={{ flex: 1 }} />
          <Pressable
            onPress={() => {
              haptics.select();
              setRound((value) => value + 1);
            }}
            accessibilityRole="button"
            accessibilityLabel="Suggest something else"
            hitSlop={10}
          >
            <SymbolView name="arrow.triangle.2.circlepath" size={18} tintColor={colors.link} />
          </Pressable>
        </View>
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          {formatKcalGrouped(Math.max(0, Math.round(remaining.kcal)))} kcal and{' '}
          {Math.max(0, Math.round(remaining.protein_g))} g protein left today
        </Text>
      </View>
      <QuickRecipes picks={picks} kcalLeft={remaining.kcal} offset={round} />
      <GapCloserCard remaining={remaining} refreshKey={round} />
    </View>
  );
}
