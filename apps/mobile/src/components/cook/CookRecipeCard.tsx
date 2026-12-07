import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';

import { haveLabel, expiringLabel, type CookCard } from '@/lib/cookSections';
import { formatKcalGrouped } from '@/lib/nutrition';
import { fitsYourDay, recipeVisual } from '@/lib/quickRecipe';
import { shortFoodName } from '@/lib/recipes';
import { useTheme } from '@/theme';
import type { IsoDate, Macros } from '@/types/api';

import { RecipeCircle } from './RecipeBits';

/**
 * One segment per ingredient: filled when the pantry has enough, an empty outline when it does
 * not. The text beside it says the same count, so the meter never relies on color alone.
 */
export function IngredientMeter({ have, total }: { have: number; total: number }) {
  const { colors } = useTheme();
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{ flexDirection: 'row', gap: 3, flex: 1, maxWidth: 140 }}
    >
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            height: 6,
            borderRadius: 3,
            backgroundColor: i < have ? colors.quickRecipeRing : 'transparent',
            borderWidth: i < have ? 0 : 1,
            borderColor: colors.chipBorder,
          }}
        />
      ))}
    </View>
  );
}

/**
 * A recipe on the Cook tab: name, time and per-serving numbers, how much of it the pantry
 * covers, what it does to the day, and the expiring item it would use. A one-away card ends
 * with the missing ingredient and a one-tap "Add to list".
 */
export function CookRecipeCard({
  card,
  today,
  remaining,
  listed,
  onToggleList,
}: {
  card: CookCard;
  today: IsoDate;
  remaining?: Macros;
  /** One-away cards: whether the missing ingredient is on the shopping list already. */
  listed?: boolean;
  onToggleList?: () => void;
}) {
  const { colors, spacing, radii, typography } = useTheme();
  const { recipe, match, useSoon, missing } = card;
  const per = recipe.per_serving;
  const kcal = formatKcalGrouped(per.kcal);
  const protein = Math.round(per.protein_g);
  const have = haveLabel(match);
  const soon = useSoon ? expiringLabel(useSoon, today) : null;
  const fit = remaining ? fitsYourDay(per.kcal, per.protein_g, remaining) : null;
  const over = remaining ? per.kcal > remaining.kcal : false;
  const oneAway = !match.makeable && missing.length === 1 ? missing[0]! : null;
  const missingName = oneAway ? shortFoodName(oneAway.ingredient.food_name) : null;

  return (
    <View
      style={{
        borderRadius: radii.xlSoft,
        borderWidth: 1,
        borderColor: match.makeable ? colors.primarySoftBorder : colors.cardBorder,
        backgroundColor: match.makeable ? colors.primarySoft : colors.surface,
        overflow: 'hidden',
      }}
    >
      <Pressable
        onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: recipe.id } })}
        accessibilityRole="button"
        accessibilityLabel={[
          recipe.name,
          `${recipe.minutes} minutes`,
          `${kcal} calories and ${protein} grams protein per serving`,
          `you have ${have.toLowerCase()}`,
          soon,
          fit,
        ]
          .filter(Boolean)
          .join(', ')}
        style={({ pressed }) => ({
          padding: spacing.lg,
          gap: spacing.sm,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <RecipeCircle visual={recipeVisual(recipe)} size={44} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[typography.body, { color: colors.text, fontWeight: '700' }]}>
              {recipe.name}
            </Text>
            <Text style={[typography.label, { color: colors.textSecondary }]}>
              {recipe.minutes} min · {kcal} kcal · {protein} g protein
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <IngredientMeter have={match.haveCount} total={match.total} />
          <Text style={[typography.caption, { color: colors.textSecondary }]}>{have}</Text>
        </View>

        {soon ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <SymbolView name="clock" tintColor={colors.warning} size={13} />
            <Text style={[typography.caption, { color: colors.warning, fontWeight: '600' }]}>
              {soon}
            </Text>
          </View>
        ) : null}

        {fit ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <SymbolView
              name={over ? 'exclamationmark.circle' : 'checkmark.circle'}
              tintColor={over ? colors.warning : colors.textMuted}
              size={13}
            />
            <Text style={[typography.caption, { flex: 1, color: colors.textMuted }]}>{fit}</Text>
          </View>
        ) : null}
      </Pressable>

      {oneAway && onToggleList ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            paddingVertical: spacing.sm,
            paddingHorizontal: spacing.lg,
            borderTopWidth: 1,
            borderTopColor: match.makeable ? colors.primarySoftBorder : colors.cardBorder,
          }}
        >
          <Text style={[typography.label, { flex: 1, color: colors.text }]}>
            Missing <Text style={{ fontWeight: '700' }}>{missingName!.toLowerCase()}</Text>
          </Text>
          <Pressable
            onPress={onToggleList}
            accessibilityRole="button"
            accessibilityLabel={
              listed
                ? `${missingName} is on your shopping list. Tap to take it off`
                : `Add ${missingName} to your shopping list`
            }
            hitSlop={6}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.xs,
              paddingVertical: spacing.xs + 2,
              paddingHorizontal: spacing.md,
              borderRadius: radii.pill,
              backgroundColor: listed ? colors.briefChipExpiry : colors.surfaceMuted,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <SymbolView
              name={listed ? 'checkmark' : 'plus'}
              size={12}
              weight="bold"
              tintColor={listed ? colors.onBriefChipExpiry : colors.text}
            />
            <Text
              style={[
                typography.label,
                { color: listed ? colors.onBriefChipExpiry : colors.text, fontWeight: '600' },
              ]}
            >
              {listed ? 'On your list' : 'Add to list'}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
