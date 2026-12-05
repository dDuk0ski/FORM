import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';

import { softShadow } from '@/components/food/softShadow';
import { useCookingSession, useSaveCookingSession } from '@/hooks/useCookingSession';
import { useTheme } from '@/theme';

// The "recipe mini viewer" frame: "Pineapple Chicken · step 2 of 4", shown while a recipe is
// mid-cook (floating over the bottom of Today, at the top of Cook). Tap it or the chevron to go
// back to cooking mode at the same step; the x drops the session.
export function CookingBar({ floating = false }: { floating?: boolean }) {
  const { colors, spacing, radii, typography } = useTheme();
  const { data: session } = useCookingSession();
  const save = useSaveCookingSession();
  if (!session) return null;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: radii.xlSoft,
        backgroundColor: colors.cookingBar,
        paddingLeft: spacing.lg,
        ...(floating ? softShadow(colors) : null),
      }}
    >
      <Pressable
        onPress={() =>
          router.push({
            pathname: '/cooking/[id]',
            params: { id: session.recipe_id, made: String(session.servings_made) },
          })
        }
        accessibilityRole="button"
        accessibilityLabel={`Resume cooking ${session.recipe_name}, step ${session.step + 1} of ${session.steps_total}`}
        style={({ pressed }) => ({
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingVertical: spacing.md,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <SymbolView name="frying.pan.fill" tintColor={colors.onCookingBar} size={22} />
        <View style={{ flex: 1 }}>
          <Text
            numberOfLines={1}
            style={[typography.body, { color: colors.onCookingBar, fontWeight: '700' }]}
          >
            {session.recipe_name}
          </Text>
          <Text style={[typography.caption, { color: colors.onCookingBar, opacity: 0.75 }]}>
            Cooking · step {session.step + 1} of {session.steps_total}
          </Text>
        </View>
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 16,
            backgroundColor: colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <SymbolView name="chevron.up" size={13} weight="bold" tintColor={colors.text} />
        </View>
      </Pressable>
      <Pressable
        onPress={() => save.mutate(null)}
        accessibilityRole="button"
        accessibilityLabel="Stop cooking"
        hitSlop={8}
        style={{ padding: spacing.md }}
      >
        <SymbolView name="xmark" tintColor={colors.onCookingBar} size={14} />
      </Pressable>
    </View>
  );
}
