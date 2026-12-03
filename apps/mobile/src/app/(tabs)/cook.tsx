import { router } from 'expo-router';
import { Button, ErrorState, LoadingState } from '@/components';
// Cook: seeded recipes and what can be made from the pantry right now.
// TODO(Cook): list `recipes` with `recipe_ingredients`, and a "Cook Now"
// filter showing only recipes makeable from current pantry_items.
// TODO(Cook): cooking calls the log_cooked_recipe Postgres function
// (recipe_id, servings_made, servings_eaten), which logs the meal and deducts stock in one
// transaction. Invalidate ['ml', 'today'] afterwards.
import { Alert, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatDayHeading } from '@/lib/dates';
import { useTheme } from '@/theme';
import { CookSummaryCard } from '@/components/cook/CookSummaryCard';
import { HiveGrid } from '@/components/cook/HiveGrid';
import { useHive, useHiveItems, useSetHive } from '@/hooks/useCook';
import type { CookPantryItem } from '@/types/cook';

export default function CookScreen() {
  const { colors, spacing, radii, typography } = useTheme();
  const hive = useHiveItems();
  const savedHive = useHive();
  const setHive = useSetHive();

  // Long press on a hive cell: ask first, then take that food out of the hive.
  // The pantry itself is never changed here.
  const confirmRemove = (item: CookPantryItem) => {
    Alert.alert(`Remove ${item.name}?`, 'It stays in your pantry.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => setHive.mutate((savedHive.data ?? []).filter((id) => id !== item.id)),
      },
    ]);
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.headerHome }}>
      {/* White behind the bottom half, so overscrolling past the sheet never shows green. */}
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: '50%',
          backgroundColor: colors.surface,
        }}
      />
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        {/* Top area: date, title, avatar, use-soon card */}
        <View style={{ padding: spacing.lg, gap: spacing.lg }}>
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            {formatDayHeading()}
          </Text>
          <Text style={[typography.title, { color: colors.text }]}>Cook</Text>
          {/* Fixed text for now. Later this comes from the AI, through the backend. */}
          <CookSummaryCard
            title="Use these items soon"
            text="Chicken and spinach go off in the next two days. Add them to your hive and I'll find recipes that use them first."
            chips={['Chicken expires tomorrow', 'Spinach expires in 2 days']}
          />
        </View>

        <View
          style={{
            flex: 1,
            backgroundColor: colors.surface,
            borderTopLeftRadius: radii.sheet,
            borderTopRightRadius: radii.sheet,
            padding: spacing.lg,
            gap: spacing.lg,
          }}
        >
          <Text style={[typography.heading, { color: colors.text }]}>Your recipe hive</Text>
          <View
            style={{
              flexGrow: 1,
              minHeight: 220,
              width: '100%',
              alignItems: 'center',
              justifyContent: 'center',
              borderColor: colors.border,
              borderStyle: 'dashed',
            }}
          >
            {/* Your saved hive (from What's Cooking), with the "+" cell at the end. */}
            {hive.error ? (
              <ErrorState message="Your hive couldn't be loaded." />
            ) : hive.isLoading ? (
              <LoadingState label="Loading your hive…" />
            ) : (
              <HiveGrid
                items={hive.items}
                onAdd={() => router.push('/whats-cooking')}
                onRemove={confirmRemove}
              />
            )}
          </View>
          <Button title="Generate Recipes" variant="soft" onPress={() => router.push('/recipes')} />
          <Text style={[typography.caption, { color: colors.textMuted, textAlign: 'center' }]}>
            Nothing picked? I&apos;ll use your pantry.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
