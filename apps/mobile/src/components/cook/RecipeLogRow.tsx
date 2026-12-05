import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { formatShortDate, localDateOf, todayLocal, addDays } from '@/lib/dates';
import { servingsLabel } from '@/lib/recipes';
import { useTheme } from '@/theme';
import type { RecipeLog } from '@/types/recipe';

function cookedWhen(cookedAt: string): string {
  const day = localDateOf(cookedAt);
  const today = todayLocal();
  if (day === today) return 'Today';
  if (day === addDays(today, -1)) return 'Yesterday';
  return formatShortDate(day);
}

/** One cook from the history: name, when, made and eaten. Opens the recipe. */
export function RecipeLogRow({ log, divider }: { log: RecipeLog; divider: boolean }) {
  const { colors, spacing, typography } = useTheme();
  const when = cookedWhen(log.cooked_at);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: log.recipe_id } })}
      accessibilityRole="button"
      accessibilityLabel={`${log.recipe_name}, cooked ${when}, made ${servingsLabel(log.servings_made)}, ate ${log.servings_eaten}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.md,
        borderTopWidth: divider ? 1 : 0,
        borderTopColor: colors.cardBorder,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <View style={{ flex: 1, gap: spacing.xs / 2 }}>
        <Text style={[typography.body, { color: colors.text, fontWeight: '600' }]}>
          {log.recipe_name}
        </Text>
        <Text style={[typography.label, { color: colors.textMuted }]}>
          Made {log.servings_made} · ate {log.servings_eaten}
        </Text>
      </View>
      <Text style={[typography.label, { color: colors.textSecondary }]}>{when}</Text>
    </Pressable>
  );
}
