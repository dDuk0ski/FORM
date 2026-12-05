import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';

import { useCookingSession, useSaveCookingSession } from '@/hooks/useCookingSession';
import { useTheme } from '@/theme';

// "Cooking Pineapple Chicken · step 2 of 4": shown on Today and Cook while a recipe is
// mid-cook. Tap to go back to cooking mode at the same step; the x drops the session.
export function CookingBar() {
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
        backgroundColor: colors.stepper,
        paddingLeft: spacing.lg,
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
        <SymbolView name="frying.pan.fill" tintColor={colors.stepperText} size={22} />
        <View style={{ flex: 1 }}>
          <Text
            numberOfLines={1}
            style={[typography.label, { color: colors.stepperText, fontWeight: '700' }]}
          >
            Cooking {session.recipe_name}
          </Text>
          <Text style={[typography.caption, { color: colors.stepperText, opacity: 0.8 }]}>
            Step {session.step + 1} of {session.steps_total} · tap to continue
          </Text>
        </View>
      </Pressable>
      <Pressable
        onPress={() => save.mutate(null)}
        accessibilityRole="button"
        accessibilityLabel="Stop cooking"
        hitSlop={8}
        style={{ padding: spacing.md }}
      >
        <SymbolView name="xmark" tintColor={colors.stepperText} size={16} />
      </Pressable>
    </View>
  );
}
