import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Button } from '@/components';
import { useAddPantryItem } from '@/hooks/usePantry';
import { useShoppingList, useUpdateShoppingList } from '@/hooks/useShoppingList';
import { haptics } from '@/lib/haptics';
import { enterFade, exitFade, layoutMotion } from '@/lib/motion';
import { sortForDisplay, toPantryInput, type ShoppingItem } from '@/lib/shoppingList';
import { useTheme } from '@/theme';

function ShoppingRow({
  item,
  onToggle,
  onRemove,
}: {
  item: ShoppingItem;
  onToggle: () => void;
  onRemove: () => void;
}) {
  const { colors, spacing, typography } = useTheme();
  const detail = [item.grams !== null ? `${item.grams} g` : null, item.recipe_name ? `for ${item.recipe_name}` : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <Animated.View
      entering={enterFade()}
      exiting={exitFade}
      layout={layoutMotion}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.md - 2,
        borderBottomWidth: 1,
        borderBottomColor: colors.cardBorder,
      }}
    >
      <Pressable
        onPress={onToggle}
        hitSlop={8}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: item.checked }}
        accessibilityLabel={`${item.name}${detail ? `, ${detail}` : ''}`}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}
      >
        <SymbolView
          name={item.checked ? 'checkmark.circle.fill' : 'bag'}
          tintColor={item.checked ? colors.foodTabSage : colors.missingIngredient}
          size={22}
        />
        <View style={{ flex: 1 }}>
          <Text
            style={[
              typography.body,
              {
                color: item.checked ? colors.textMuted : colors.text,
                fontWeight: '600',
                textDecorationLine: item.checked ? 'line-through' : 'none',
              },
            ]}
          >
            {item.name}
          </Text>
          {detail ? (
            <Text style={[typography.caption, { color: colors.textMuted }]}>{detail}</Text>
          ) : null}
        </View>
      </Pressable>
      <Pressable onPress={onRemove} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove ${item.name}`}>
        <SymbolView name="xmark" tintColor={colors.textMuted} size={14} />
      </Pressable>
    </Animated.View>
  );
}

// The shopping list: what recipes are missing, plus anything typed in. Tick things off in the
// shop, then put the bought ones straight into the pantry.
export default function ShoppingListScreen() {
  const { colors, spacing, radii, typography } = useTheme();
  const { data } = useShoppingList();
  const { mutate: update } = useUpdateShoppingList();
  const addToPantry = useAddPantryItem();
  const [draft, setDraft] = useState('');
  const [storing, setStoring] = useState(false);

  const items = sortForDisplay(data ?? []);
  const bought = items.filter((item) => item.checked);
  const toBuy = items.length - bought.length;

  const addDraft = () => {
    if (!draft.trim()) return;
    update({ type: 'add', item: { name: draft } });
    setDraft('');
  };

  // Each bought item becomes a pantry row; only the ones that saved leave the list.
  const putAway = async () => {
    setStoring(true);
    const saved: string[] = [];
    for (const item of bought) {
      try {
        await addToPantry.mutateAsync(toPantryInput(item));
        saved.push(item.id);
      } catch {
        // stays on the list, ticked, to try again
      }
    }
    setStoring(false);
    if (saved.length) {
      haptics.success();
      update({ type: 'removeMany', ids: saved });
    }
    if (saved.length < bought.length) {
      Alert.alert('Some items were not added', 'They are still on your list. Try again in a moment.');
    }
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ width: '90%', alignSelf: 'center', paddingTop: spacing.xl, paddingBottom: spacing.xl, gap: spacing.lg }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text accessibilityRole="header" style={[typography.navTitle, { color: colors.text }]}>
          Shopping list
        </Text>
        <Text style={[typography.label, { color: colors.textMuted }]}>
          {toBuy === 0 ? 'All done' : `${toBuy} to buy`}
        </Text>
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingHorizontal: spacing.lg,
          borderRadius: radii.pill,
          backgroundColor: colors.surfaceMuted,
        }}
      >
        <SymbolView name="plus" tintColor={colors.textMuted} size={16} />
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={addDraft}
          placeholder="Add an item"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Add an item to the shopping list"
          returnKeyType="done"
          submitBehavior="submit"
          style={[typography.body, { flex: 1, color: colors.text, paddingVertical: spacing.md }]}
        />
      </View>

      {items.length === 0 ? (
        <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center', marginTop: spacing.lg }]}>
          Nothing to buy. Tap the plus next to a missing ingredient in a recipe to add it here.
        </Text>
      ) : (
        <View>
          {items.map((item) => (
            <ShoppingRow
              key={item.id}
              item={item}
              onToggle={() => {
                haptics.select();
                update({ type: 'check', id: item.id, checked: !item.checked });
              }}
              onRemove={() => update({ type: 'remove', id: item.id })}
            />
          ))}
        </View>
      )}

      {bought.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <Button
            title={storing ? 'Adding…' : `Put ${bought.length} in pantry`}
            variant="soft"
            disabled={storing}
            onPress={putAway}
          />
          <Button
            title="Clear bought"
            variant="softOutline"
            disabled={storing}
            onPress={() => update({ type: 'clearChecked' })}
          />
        </View>
      ) : null}

    </ScrollView>
  );
}
