import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, OptionPills, type PillOption } from '@/components';
import { PressableScale } from '@/components/motion';
import { useFood } from '@/hooks/useFoodSearch';
import { usePantry } from '@/hooks/usePantry';
import { useShoppingList } from '@/hooks/useShoppingList';
import { formatKcalGrouped } from '@/lib/nutrition';
import { categoryIcon, expiresInLabel, formatAmount, freshness, freshnessLevel, servingKcal } from '@/lib/pantry';
import { useTheme } from '@/theme';
import type { PantryItem } from '@/types/pantry';

// Pantry: what food the user has at home.
// TODO(Pantry): add an item by food search or barcode, with quantity and
// expiry date. Barcode lookup goes through the server (Open Food Facts, cached in `foods`).
// TODO(Pantry, stretch goal): receipt scanning — upload to Supabase Storage, then
// ml.parseReceipt (POST /receipt); confirm every item, flag confidence < 0.6.

type Category = 'all' | 'produce' | 'protein' | 'dairy' | 'bakery';

const CATEGORIES: PillOption<Category>[] = [
  { value: 'all', label: 'All' },
  { value: 'produce', label: 'Produce' },
  { value: 'protein', label: 'Protein' },
  { value: 'dairy', label: 'Dairy' },
  { value: 'bakery', label: 'Bakery' },
];

function PantryCard({ item }: { item: PantryItem }) {
  const { colors, spacing, radii, typography } = useTheme();
  const level = freshnessLevel(item.expiration_date);
  const food = useFood(item.food_id ?? undefined);
  // Calories in what is on the shelf when the grams are known, else per serving. Nothing at
  // all for a food without nutrient data, rather than a dash that looks like a broken value.
  const per100 = food.data?.macros_per_100g.kcal ?? null;
  const serving = food.data ? servingKcal(food.data) : null;
  const kcalLabel =
    per100 !== null && item.grams
      ? `${formatKcalGrouped(Math.round((per100 * item.grams) / 100))} kcal`
      : serving
        ? `${serving.kcal} kcal / ${serving.per}`
        : null;
  // expired fills the bar in dark red instead of showing it empty
  const fill = level === 'expired' ? 1 : freshness(item.expiration_date);
  const barColor =
    level === 'expired'
      ? colors.danger
      : level === 'bad'
        ? colors.progressOver
        : level === 'warning'
          ? colors.progressWarning
          : colors.progressGood;

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Edit ${item.name}, ${item.quantity} ${item.unit}`}
      onPress={() => router.push({ pathname: '/pantry-item', params: { id: item.id } })}
      style={{
        flex: 1,
        height: 170,
        padding: spacing.md,
        borderRadius: radii.xlSoft,
        borderWidth: 1,
        borderColor: colors.cardBorder,
        backgroundColor: colors.surface,
        shadowColor: colors.shadow,
        shadowOpacity: 0.06,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
      }}
    >
      {/* circle that stretches into a pill for longer labels */}
      <View
        style={{
          alignSelf: 'flex-start',
          minWidth: 32,
          height: 32,
          paddingHorizontal: spacing.sm,
          borderRadius: radii.pill,
          backgroundColor: colors.progressTrack,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={[typography.caption, { color: colors.text, fontWeight: '700' }]}>
          {formatAmount(item.quantity, item.unit)}
        </Text>
      </View>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xs }}>
        <SymbolView name={categoryIcon(item.category)} tintColor={colors.textMuted} size={36} />
        <Text numberOfLines={1} style={[typography.label, { color: colors.text, fontWeight: '600' }]}>
          {item.name}
        </Text>
      </View>

      <View style={{ width: '90%', alignSelf: 'center', gap: spacing.xs }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text numberOfLines={1} style={[typography.caption, { flexShrink: 1, color: colors.textMuted }]}>
            {kcalLabel ?? ''}
          </Text>
          {item.expiration_date ? (
            <Text
              style={[
                typography.caption,
                { color: level === 'expired' ? colors.danger : colors.textMuted, fontWeight: '600' },
              ]}
            >
              {expiresInLabel(item.expiration_date)}
            </Text>
          ) : null}
        </View>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={item.expiration_date ? `Expires: ${expiresInLabel(item.expiration_date)}` : 'No expiration date'}
          style={{ height: 6, borderRadius: radii.pill, backgroundColor: colors.progressTrack, overflow: 'hidden' }}
        >
          <View style={{ width: `${fill * 100}%`, height: '100%', borderRadius: radii.pill, backgroundColor: barColor }} />
        </View>
      </View>
    </PressableScale>
  );
}

export default function PantryScreen() {
  const { colors, spacing, radii, typography } = useTheme();
  const { data, isPending, error, refetch } = usePantry();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category>('all');

  const addItem = () => router.push('/pantry-item');
  const shopping = useShoppingList();
  const toBuy = (shopping.data ?? []).filter((item) => !item.checked).length;

  const search = query.trim().toLowerCase();
  const items = (data ?? []).filter(
    (item) =>
      (category === 'all' || item.category?.toLowerCase() === category) &&
      (search === '' || item.name.toLowerCase().includes(search)),
  );
  const title = category === 'all' ? 'All items' : CATEGORIES.find((c) => c.value === category)?.label;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.headerPantry }}>
      {/* same header as the other tabs: big title on the left, a line under it */}
      <View style={{ width: '90%', alignSelf: 'center', marginTop: spacing.md, gap: spacing.xs }}>
        <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
          Pantry
        </Text>
        <Text style={[typography.body, { color: colors.textSecondary }]}>What you have at home.</Text>
      </View>

      {/* search + add */}
      <View style={{ width: '90%', alignSelf: 'center', flexDirection: 'row', gap: 10, marginTop: spacing.lg }}>
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            paddingHorizontal: spacing.lg,
            borderRadius: radii.pill,
            backgroundColor: colors.surface,
          }}
        >
          <SymbolView name="magnifyingglass" tintColor={colors.textMuted} size={18} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search or add an item"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Search pantry"
            autoCorrect={false}
            returnKeyType="search"
            clearButtonMode="while-editing"
            style={[typography.body, { flex: 1, color: colors.text, paddingVertical: spacing.md }]}
          />
        </View>
        <Pressable
          onPress={() => router.push('/shopping-list')}
          accessibilityRole="button"
          accessibilityLabel={toBuy ? `Shopping list, ${toBuy} to buy` : 'Shopping list'}
          style={({ pressed }) => ({
            width: 48,
            height: 48,
            borderRadius: radii.pill,
            backgroundColor: colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <SymbolView name="bag" tintColor={colors.text} size={20} />
          {toBuy > 0 ? (
            <View
              style={{
                position: 'absolute',
                top: 2,
                right: 2,
                minWidth: 18,
                height: 18,
                paddingHorizontal: 4,
                borderRadius: 9,
                backgroundColor: colors.missingIngredient,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={[typography.caption, { color: colors.onPrimary, fontWeight: '700', fontSize: 11, lineHeight: 14 }]}>
                {toBuy > 9 ? '9+' : toBuy}
              </Text>
            </View>
          ) : null}
        </Pressable>
        <Pressable
          onPress={() => router.push('/grocery-scan')}
          accessibilityRole="button"
          accessibilityLabel="Scan groceries"
          accessibilityHint="Keeps the camera open to add several items in a row"
          style={({ pressed }) => ({
            width: 48,
            height: 48,
            borderRadius: radii.pill,
            backgroundColor: colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <SymbolView name="barcode.viewfinder" tintColor={colors.text} size={20} />
        </Pressable>
        <Pressable
          onPress={addItem}
          accessibilityRole="button"
          accessibilityLabel="Add item"
          style={({ pressed }) => ({
            width: 48,
            height: 48,
            borderRadius: radii.pill,
            backgroundColor: colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <SymbolView name="plus" tintColor={colors.text} size={20} />
        </Pressable>
      </View>

      {/* categories, centered but scrolls if they don't fit */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, marginTop: spacing.md }}
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: '5%' }}
      >
        <OptionPills options={CATEGORIES} selected={category} onSelect={setCategory} accessibilityLabel="Category" />
      </ScrollView>

      {/* white sheet */}
      <View
        style={{
          flex: 1,
          marginTop: spacing.md,
          backgroundColor: colors.surface,
          borderTopLeftRadius: radii.sheet,
          borderTopRightRadius: radii.sheet,
          paddingTop: spacing.xl,
        }}
      >
        <View
          style={{
            width: '90%',
            alignSelf: 'center',
            flexDirection: 'row',
            justifyContent: 'space-between',
            marginBottom: spacing.md,
          }}
        >
          <Text style={[typography.body, { color: colors.text, fontWeight: '600' }]}>{title}</Text>
          {data ? (
            <Text style={[typography.label, { color: colors.textMuted, fontWeight: '600' }]}>
              {items.length === 1 ? '1 item' : `${items.length} items`}
            </Text>
          ) : null}
        </View>

        {isPending ? (
          <ActivityIndicator accessibilityLabel="Loading pantry" style={{ marginTop: spacing.xl }} />
        ) : error ? (
          <View style={{ width: '90%', alignSelf: 'center', gap: spacing.md }}>
            <Text style={[typography.body, { color: colors.danger }]}>{error.message}</Text>
            <Button title="Retry" variant="secondary" onPress={() => refetch()} />
          </View>
        ) : (
          <FlatList
            // odd count gets an empty spacer so the last card stays half width
            data={items.length % 2 === 1 ? [...items, null] : items}
            keyExtractor={(item) => item?.id ?? 'spacer'}
            numColumns={2}
            renderItem={({ item }) => (item ? <PantryCard item={item} /> : <View style={{ flex: 1 }} />)}
            columnWrapperStyle={{ gap: 12 }}
            contentContainerStyle={{ width: '90%', alignSelf: 'center', gap: 12, paddingBottom: spacing.xl }}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center', marginTop: spacing.xl }]}>
                {data.length === 0
                  ? 'Your pantry is empty. Tap + to add food, or scan your groceries.'
                  : 'No items match'}
              </Text>
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
}
