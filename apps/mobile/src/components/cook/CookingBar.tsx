import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { softShadow } from '@/components/food/softShadow';
import { useCookingSession, useSaveCookingSession } from '@/hooks/useCookingSession';
import { useTheme } from '@/theme';
import { enterFade, exitFade, layoutMotion } from '@/lib/motion';

// The "recipe mini viewer" frame: "Pineapple Chicken · step 2 of 4", shown while a recipe is
// mid-cook (floating over the bottom of Today, at the top of Cook). Tap it or the chevron to go
// back to cooking mode at the same step; the x drops the session. `compact` is the slim pill it
// shrinks to while Today is scrolled, so it covers less of the screen.
export function CookingBar({ floating = false, compact = false }: { floating?: boolean; compact?: boolean }) {
  const { colors, spacing, radii, typography } = useTheme();
  const { data: session } = useCookingSession();
  const save = useSaveCookingSession();
  if (!session) return null;

  return (
    <Animated.View
      layout={layoutMotion}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: compact ? radii.pill : radii.xlSoft,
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
          paddingVertical: compact ? spacing.sm : spacing.md,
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
          {compact ? null : (
            // the fade sits on a wrapper: the text's own opacity would fight the entering animation
            <Animated.View entering={enterFade()} exiting={exitFade}>
              <Text style={[typography.caption, { color: colors.onCookingBar, opacity: 0.75 }]}>
                Cooking · step {session.step + 1} of {session.steps_total}
              </Text>
            </Animated.View>
          )}
        </View>
        <View
          style={{
            width: compact ? 26 : 32,
            height: compact ? 26 : 32,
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
    </Animated.View>
  );
}
