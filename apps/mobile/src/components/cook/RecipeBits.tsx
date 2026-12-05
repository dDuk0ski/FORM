import { SymbolView, type SFSymbol } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';

import type { RecipeVisual } from '@/lib/quickRecipe';
import { useTheme, type ColorTokens } from '@/theme';

/** The round recipe tile of the Quick Recipe frame: a white disc with the icon on a color. */
export function RecipeCircle({
  visual,
  size,
  selected = false,
}: {
  visual: RecipeVisual;
  size: number;
  selected?: boolean;
}) {
  const { colors } = useTheme();
  const ring = selected ? 6 : 0;
  // Small tiles get a bigger disc so the icon stays readable.
  const disc = Math.round(size * (size < 80 ? 0.5 : 0.32));
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        padding: ring ? ring + 4 : 0,
        borderWidth: ring,
        borderColor: colors.quickRecipeRing,
        backgroundColor: ring ? colors.surface : 'transparent',
      }}
    >
      <View
        style={{
          flex: 1,
          borderRadius: size,
          backgroundColor: colors[visual.tone],
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: disc,
            height: disc,
            borderRadius: disc / 2,
            backgroundColor: colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <SymbolView name={visual.icon} size={disc * 0.5} tintColor={colors.onRecipeTile} />
        </View>
      </View>
      {selected ? (
        <View
          style={{
            position: 'absolute',
            top: 0,
            right: size * 0.06,
            width: 28,
            height: 28,
            borderRadius: 14,
            backgroundColor: colors.primarySoft,
            borderWidth: 2,
            borderColor: colors.quickRecipeRing,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <SymbolView name="checkmark" size={13} weight="bold" tintColor={colors.quickRecipeRing} />
        </View>
      ) : null}
    </View>
  );
}

type ChipTone = 'neutral' | 'protein' | 'pantry' | 'missing';

const CHIP: Record<ChipTone, [keyof ColorTokens, keyof ColorTokens]> = {
  neutral: ['surfaceMuted', 'text'],
  protein: ['proteinChip', 'onProteinChip'],
  pantry: ['briefChipExpiry', 'onBriefChipExpiry'],
  missing: ['notInPantry', 'onNotInPantry'],
};

/** "⏱ 15 min", "640 kcal", "28 g P": the small rounded chips under recipe names. */
export function InfoChip({
  label,
  icon,
  tone = 'neutral',
  small = false,
}: {
  label: string;
  icon?: SFSymbol;
  tone?: ChipTone;
  small?: boolean;
}) {
  const { colors, spacing, radii, typography } = useTheme();
  const [fill, ink] = CHIP[tone];
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingVertical: small ? 2 : spacing.xs,
        paddingHorizontal: small ? spacing.sm - 2 : spacing.md,
        borderRadius: small ? radii.sm : radii.pill,
        backgroundColor: colors[fill],
      }}
    >
      {icon ? <SymbolView name={icon} size={small ? 11 : 13} tintColor={colors[ink]} /> : null}
      <Text
        style={[
          small ? typography.caption : typography.label,
          { color: colors[ink], fontWeight: '600' },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

/** The gray "Added to Dinner · Undo" bar from the recipe view frame. */
export function UndoToast({
  title,
  detail,
  onUndo,
  undoing = false,
}: {
  title: string;
  detail: string;
  onUndo?: () => void;
  undoing?: boolean;
}) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.lg,
        borderRadius: radii.xl,
        backgroundColor: colors.toast,
      }}
    >
      <View
        style={{
          width: 28,
          height: 28,
          borderRadius: 14,
          backgroundColor: colors.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <SymbolView name="checkmark" size={13} weight="bold" tintColor={colors.quickRecipeRing} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[typography.label, { color: colors.onToast, fontWeight: '700' }]}>
          {title}
        </Text>
        <Text style={[typography.caption, { color: colors.onToast, opacity: 0.85 }]}>{detail}</Text>
      </View>
      {onUndo ? (
        <Pressable
          onPress={onUndo}
          disabled={undoing}
          accessibilityRole="button"
          accessibilityLabel="Undo"
          hitSlop={8}
        >
          <Text
            style={[
              typography.label,
              { color: colors.onToast, fontWeight: '700', opacity: undoing ? 0.5 : 1 },
            ]}
          >
            Undo
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
