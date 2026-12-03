import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState, ErrorState, LoadingState } from '@/components';
import { BubbleFromPantry } from '@/components/cook/BubbleFromPantry';
import { PickedBar } from '@/components/cook/PickedBar';
import { FoodSearchField, FoodSheetScreen } from '@/components/food';
import { useCookPantry, useHive, useSetHive } from '@/hooks/useCook';
import { SAMPLE_KCAL } from '@/mocks/cookPantry';
import { type ColorTokens, useTheme } from '@/theme';
import type { CookPantryItem } from '@/types/cook';

//Whats cooking grabs existing pantry items and allows user to select which ones they want to use for recipe generation.
// The pantry and the hive come from hooks/useCook.ts; "Add To Hive" saves the picks there.

const NO_ITEMS: CookPantryItem[] = [];

const kcalOf = (id: string) => SAMPLE_KCAL[id] ?? 0;
/** Bubble colour by calories per 100 g: green for the lightest foods through to red for the densest. */
function bubbleColor(kcal: number, colors: ColorTokens): string {
  if (kcal < 25) return colors.mealLunch;
  if (kcal < 60) return colors.foodTabSage;
  if (kcal < 100) return colors.mealBreakfast;
  if (kcal < 150) return colors.macroCarbs;
  if (kcal < 300) return colors.foodTabBlush;
  return colors.foodTabRose;
}

// Fixed bubble positions because using math to calc the positions took too long on first load this may need to be change in the future
const DESIGN_WIDTH = 387;
const BLOCK_HEIGHT = 515.5;
const SLOTS = [
  { x: 17.7, y: 0.5, size: 88 },
  { x: 267.6, y: 0.6, size: 104 },
  { x: 129.2, y: 0, size: 128 },
  { x: 52.5, y: 91.1, size: 92 },
  { x: 226.1, y: 104.8, size: 96 },
  { x: 144.1, y: 142.8, size: 76 },
  { x: 315, y: 170.3, size: 68 },
  { x: 5, y: 177.2, size: 88 },
  { x: 201.2, y: 205, size: 92 },
  { x: 105.3, y: 217.5, size: 80 },
  { x: 294.8, y: 245.3, size: 84 },
  { x: 14.5, y: 272, size: 100 },
  { x: 162.6, y: 290.9, size: 72 },
  { x: 245.1, y: 321.2, size: 76 },
  { x: 92, y: 359, size: 68 },
  { x: 170, y: 372, size: 76 },
  { x: 315, y: 377, size: 72 },
  { x: 0, y: 393, size: 96 },
  { x: 235, y: 427, size: 88 },
  { x: 118, y: 445, size: 72 },
];

const FADED = 0.2;

function slotFor(index: number) {
  const slot = SLOTS[index % SLOTS.length]!;
  const block = Math.floor(index / SLOTS.length);
  return { x: slot.x, y: slot.y + block * BLOCK_HEIGHT, size: slot.size };
}

export default function WhatsCookingModal() {
  const { colors, spacing, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const pantry = useCookPantry();
  const hive = useHive();
  const setHive = useSetHive();
  const PANTRY = pantry.data ?? NO_ITEMS;
  const [edited, setEdited] = useState<string[] | null>(null);
  const picked = edited ?? hive.data ?? [];
  const [query, setQuery] = useState('');
  const [width, setWidth] = useState(0);
  const scale = width / DESIGN_WIDTH;

  const q = query.trim().toLowerCase();
  const matches = (name: string) => !q || name.toLowerCase().includes(q);
  const shown = q
    ? [
        ...PANTRY.filter((item) => matches(item.name)),
        ...PANTRY.filter((item) => !matches(item.name)),
      ]
    : PANTRY;
  const matchCount = PANTRY.filter((item) => matches(item.name)).length;

  const spots = shown.map((_, i) => slotFor(i));
  const height = Math.max(0, ...spots.map((s) => s.y + s.size)) * scale;

  const toggle = (id: string) => {
    setEdited((current) => {
      const base = current ?? hive.data ?? [];
      return base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
    });
  };

  const save = async () => {
    if (setHive.isPending) return;
    try {
      await setHive.mutateAsync(picked);
      router.back();
    } catch {}
  };

  const pickedColors = picked
    .map((id) => PANTRY.find((item) => item.id === id))
    .filter((item) => item !== undefined)
    .map((item) => bubbleColor(kcalOf(item.id), colors));

  return (
    <View style={{ flex: 1 }}>
      <FoodSheetScreen
        title="Recipe Generator"
        tint="headerAddFood"
        onBack={() => router.back()}
        subtitle={null}
        top={
          <View style={{ gap: spacing.xs }}>
            <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
              What&apos;s Cooking?
            </Text>
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              Tap what to use. Nothing picked? I&apos;ll use your pantry.
            </Text>
          </View>
        }
      >
        <FoodSearchField value={query} onChangeText={setQuery} />
        {pantry.isLoading || hive.isLoading ? <LoadingState label="Loading your pantry…" /> : null}
        {pantry.error ? (
          <ErrorState
            message="Your pantry couldn't be loaded."
            onRetry={() => void pantry.refetch()}
          />
        ) : null}
        {q && matchCount === 0 ? (
          <EmptyState
            title="No matches"
            message={`Nothing in your pantry matches "${query.trim()}".`}
          />
        ) : null}
        <View
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          style={{ height, marginHorizontal: -spacing.lg }}
        >
          {width > 0 &&
            shown.map((item, i) => {
              const spot = spots[i]!;
              const isMatch = matches(item.name);
              return (
                <View
                  key={item.id}
                  pointerEvents={isMatch ? 'auto' : 'none'}
                  style={{
                    position: 'absolute',
                    left: spot.x * scale,
                    top: spot.y * scale,
                    opacity: isMatch ? 1 : FADED,
                  }}
                >
                  <BubbleFromPantry
                    name={item.name}
                    size={spot.size * scale}
                    color={bubbleColor(kcalOf(item.id), colors)}
                    picked={picked.includes(item.id)}
                    onPress={() => toggle(item.id)}
                  />
                </View>
              );
            })}
        </View>
        <View style={{ height: 96 }} />
      </FoodSheetScreen>
      <View
        style={{
          position: 'absolute',
          left: spacing.lg,
          right: spacing.lg,
          bottom: insets.bottom + spacing.lg,
        }}
      >
        {setHive.isError ? (
          <Text
            accessibilityRole="alert"
            style={[typography.caption, { color: colors.danger, textAlign: 'center' }]}
          >
            Your picks couldn&apos;t be saved. Try again.
          </Text>
        ) : null}
        <PickedBar pickedColors={pickedColors} onConfirm={() => void save()} />
      </View>
    </View>
  );
}
