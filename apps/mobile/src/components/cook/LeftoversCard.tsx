import { Alert, Pressable, Text, View } from 'react-native';

import { useEatLeftovers } from '@/hooks/useRecipes';
import { daysBetween, formatShortDate, todayLocal } from '@/lib/dates';
import { defaultMeal } from '@/lib/nutrition';
import { cookErrorMessage, servingsLabel } from '@/lib/recipes';
import { useTheme } from '@/theme';
import type { PantryItem } from '@/types/pantry';

/** A leftovers pantry item (one with a recipe_log_id): servings left, use-by date, eat one. */
export function LeftoversCard({ item }: { item: PantryItem }) {
  const { colors, spacing, radii, typography } = useTheme();
  const eat = useEatLeftovers();
  const name = item.name.replace(/ \(leftovers\)$/, '');
  const daysLeft = item.expiration_date ? daysBetween(todayLocal(), item.expiration_date) : null;
  const useBy =
    daysLeft === null
      ? null
      : daysLeft < 0
        ? 'past its use-by date'
        : daysLeft === 0
          ? 'use today'
          : `use by ${formatShortDate(item.expiration_date!)}`;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        padding: spacing.lg,
        borderRadius: radii.xlSoft,
        borderWidth: 1,
        borderColor: colors.cardBorder,
        backgroundColor: colors.surfaceAlt,
      }}
    >
      <View style={{ flex: 1, gap: spacing.xs / 2 }}>
        <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>{name}</Text>
        <Text
          style={[
            typography.label,
            { color: daysLeft !== null && daysLeft <= 1 ? colors.warning : colors.textSecondary },
          ]}
        >
          {servingsLabel(item.quantity)} left{useBy ? ` · ${useBy}` : ''}
        </Text>
      </View>
      <Pressable
        onPress={() =>
          eat.mutate(
            { pantry_item_id: item.id, servings: 1, meal: defaultMeal() },
            { onError: (e) => Alert.alert('Not logged', cookErrorMessage(e)) },
          )
        }
        disabled={eat.isPending}
        accessibilityRole="button"
        accessibilityLabel={`Eat a serving of ${name}`}
        style={({ pressed }) => ({
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.sm,
          borderRadius: radii.pill,
          backgroundColor: colors.stepper,
          opacity: pressed || eat.isPending ? 0.7 : 1,
        })}
      >
        <Text style={[typography.label, { color: colors.stepperText, fontWeight: '700' }]}>
          Eat 1
        </Text>
      </Pressable>
    </View>
  );
}
