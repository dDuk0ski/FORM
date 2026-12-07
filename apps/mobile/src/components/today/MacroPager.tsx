import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  useWindowDimensions,
} from 'react-native';
import Animated, { FadeOut, ZoomIn } from 'react-native-reanimated';

import { ProgressBar } from '@/components/ProgressBar';
import { formatNutrientAmount, nutrientCaption, nutrientFraction } from '@/lib/dailyNutrients';
import { haptics } from '@/lib/haptics';
import { formatGrams, formatKcalGrouped } from '@/lib/nutrition';
import { useTheme } from '@/theme';
import type { Macros, MicronutrientFlag } from '@/types/api';
import type { DailyNutrient } from '@/types/nutrients';
import { DURATION, EASE_OUT, enterFade } from '@/lib/motion';

import { CalorieRing } from './CalorieRing';

type MacroPagerProps = {
  targets: Macros;
  consumed: Macros;
  remaining: Macros;
  nutrients: DailyNutrient[] | undefined;
  flags: MicronutrientFlag[];
  /** "Training day +250" on the calorie target when today's target was adjusted. */
  tag?: string | null;
  /** Tapping a target opens "Why this number?". */
  onExplain?: () => void;
};

const MACROS = [
  { key: 'protein_g', label: 'Protein', tone: 'protein' },
  { key: 'carb_g', label: 'Carbs', tone: 'carbs' },
  { key: 'fat_g', label: 'Fats', tone: 'fat' },
] as const;

/** Page 1: the calorie ring and macro bars. Page 2 ("Details"): the eight micronutrients. */
export function MacroPager({
  targets,
  consumed,
  remaining,
  nutrients,
  flags,
  tag,
  onExplain,
}: MacroPagerProps) {
  const { colors, spacing, typography } = useTheme();
  // The screen lays the card out at 90% of the window; onLayout corrects it if not.
  const window = useWindowDimensions();
  const [width, setWidth] = useState(Math.round(window.width * 0.9));
  const [page, setPage] = useState(0);
  // Each page's own height, so the card is as tall as the page showing, not the taller one.
  const [heights, setHeights] = useState<[number, number]>([0, 0]);
  const measure = (index: 0 | 1) => (event: LayoutChangeEvent) => {
    const height = Math.round(event.nativeEvent.layout.height);
    setHeights((current) => {
      if (current[index] === height) return current;
      const next: [number, number] = [...current];
      next[index] = height;
      return next;
    });
  };
  const scroller = useRef<ComponentRef<typeof ScrollView> | null>(null);

  const onLayout = (event: LayoutChangeEvent) =>
    setWidth(Math.round(event.nativeEvent.layout.width));
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width > 0) setPage(Math.round(event.nativeEvent.contentOffset.x / width));
  };
  const goTo = (next: number) => {
    scroller.current?.scrollTo({ x: next * width, animated: true });
    setPage(next);
  };
  const flagged = new Set(flags.map((flag) => flag.nutrient));

  // A moment of reward: when a log takes protein past its target, the rings pulse, the phone
  // buzzes and a chip says so for a few seconds. Only on the crossing, never on first load.
  const proteinHit = targets.protein_g > 0 && consumed.protein_g >= targets.protein_g;
  const wasHit = useRef(proteinHit);
  const [pulse, setPulse] = useState(0);
  const [cheer, setCheer] = useState(false);
  useEffect(() => {
    if (proteinHit && !wasHit.current) {
      haptics.success();
      setPulse((value) => value + 1);
      setCheer(true);
      const timer = setTimeout(() => setCheer(false), 3500);
      wasHit.current = proteinHit;
      return () => clearTimeout(timer);
    }
    wasHit.current = proteinHit;
  }, [proteinHit]);

  return (
    <View onLayout={onLayout} style={{ gap: spacing.sm }}>
      {width > 0 ? (
        <ScrollView
          ref={scroller}
          horizontal
          pagingEnabled
          style={heights[page] ? { height: heights[page] } : undefined}
          contentContainerStyle={{ alignItems: 'flex-start' }}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onScroll}
        >
          <View
            onLayout={measure(0)}
            style={{ width, flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}
          >
            <Pressable
              onPress={onExplain}
              disabled={!onExplain}
              accessibilityRole={onExplain ? 'button' : undefined}
              accessibilityLabel={`${formatKcalGrouped(consumed.kcal)} of ${formatKcalGrouped(targets.kcal)} calories eaten${tag ? `. ${tag}` : ''}`}
              accessibilityHint={onExplain ? 'Shows why this is your target' : undefined}
              style={({ pressed }) => ({ alignItems: 'center', opacity: pressed ? 0.8 : 1 })}
            >
              <CalorieRing
                eaten={consumed.kcal}
                target={targets.kcal}
                protein={{ eaten: consumed.protein_g, target: targets.protein_g }}
                carbs={{ eaten: consumed.carb_g, target: targets.carb_g }}
                pulse={pulse}
              />
              {cheer ? (
                <Animated.View
                  entering={ZoomIn.duration(DURATION.base).easing(EASE_OUT)}
                  exiting={FadeOut.duration(250)}
                  accessibilityLiveRegion="polite"
                  style={{
                    position: 'absolute',
                    bottom: -spacing.sm,
                    paddingHorizontal: spacing.sm,
                    paddingVertical: 2,
                    borderRadius: 999,
                    backgroundColor: colors.macroProtein,
                  }}
                >
                  <Text style={[typography.caption, { color: colors.surface, fontWeight: '700' }]}>
                    Protein target hit
                  </Text>
                </Animated.View>
              ) : null}
              {tag ? (
                <Animated.View
                  entering={enterFade()}
                  style={{
                    marginTop: spacing.sm,
                    paddingHorizontal: spacing.sm,
                    paddingVertical: 2,
                    borderRadius: 999,
                    backgroundColor: colors.surfaceMuted,
                  }}
                >
                  <Text style={[typography.caption, { color: colors.text }]}>{tag}</Text>
                </Animated.View>
              ) : null}
            </Pressable>
            <View style={{ flex: 1, gap: spacing.sm }}>
              {MACROS.map(({ key, label, tone }) => {
                const left = remaining[key];
                return (
                  <Pressable
                    key={key}
                    onPress={onExplain}
                    disabled={!onExplain}
                    accessibilityRole={onExplain ? 'button' : undefined}
                    accessibilityLabel={`${label}, ${Math.round(targets[key])} g target`}
                    accessibilityHint={onExplain ? 'Shows why this is your target' : undefined}
                    style={({ pressed }) => ({ gap: spacing.xs, opacity: pressed ? 0.8 : 1 })}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={[typography.label, { color: colors.text }]}>{label}</Text>
                      <Text style={[typography.caption, { color: colors.textMuted }]}>
                        {left >= 0
                          ? `${formatGrams(Math.round(left))} g left`
                          : `${formatGrams(Math.round(-left))} g over`}
                      </Text>
                    </View>
                    <ProgressBar
                      tone={tone}
                      fraction={targets[key] > 0 ? consumed[key] / targets[key] : 0}
                      accessibilityLabel={`${label} progress`}
                    />
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View onLayout={measure(1)} style={{ width, gap: spacing.sm }}>
            {nutrients ? (
              nutrients.map((nutrient) => {
                const fraction = nutrientFraction(nutrient);
                const caption = nutrientCaption(nutrient);
                const low = flagged.has(nutrient.code);
                return (
                  <View key={nutrient.code} style={{ gap: 2 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={[typography.label, { color: colors.text }]}>
                        {nutrient.name}
                        {low ? (
                          <Text style={{ color: colors.warning }}> · low this week</Text>
                        ) : null}
                      </Text>
                      <Text style={[typography.caption, { color: colors.textMuted }]}>
                        {formatNutrientAmount(nutrient.amount, nutrient.unit)}
                        {caption ? ` · ${caption}` : ''}
                      </Text>
                    </View>
                    <ProgressBar
                      fraction={fraction ?? 0}
                      tone="calories"
                      accessibilityLabel={`${nutrient.name} progress`}
                    />
                  </View>
                );
              })
            ) : (
              <Text style={[typography.body, { color: colors.textMuted }]}>Loading nutrients…</Text>
            )}
            {nutrients?.some((n) => n.unknown > 0) ? (
              <Text style={[typography.caption, { color: colors.textMuted }]}>
                Some foods have no value for a nutrient; those are left out, not counted as zero.
              </Text>
            ) : null}
          </View>
        </ScrollView>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', gap: spacing.xs }}>
          {[0, 1].map((index) => (
            <View
              key={index}
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: index === page ? colors.progressGood : colors.ringTrack,
              }}
            />
          ))}
        </View>
        <Pressable
          onPress={() => goTo(page === 0 ? 1 : 0)}
          accessibilityRole="button"
          hitSlop={8}
          style={{ position: 'absolute', right: 0 }}
        >
          <Text
            style={[
              typography.caption,
              { color: colors.textMuted, textDecorationLine: 'underline' },
            ]}
          >
            {page === 0 ? 'Details' : 'Macros'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
