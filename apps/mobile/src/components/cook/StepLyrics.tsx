import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';
import { SMOOTH } from '@/lib/motion';
import { useTheme, withAlpha } from '@/theme';
import type { RecipeStep } from '@/types/recipe';

export type LyricState = 'past' | 'current' | 'future';
const OPACITY: Record<LyricState, number> = { past: 0.35, current: 1, future: 0.45 };

/** One step, lyrics style: large text that brightens when it is the step in focus. */
export function LyricLine({
  text,
  label,
  state,
  onPress,
  onLayout,
  children,
}: {
  text: string;
  /** Small line above, like "02 · 4 min". */
  label?: string;
  state: LyricState;
  onPress: () => void;
  onLayout: (y: number) => void;
  children?: ReactNode;
}) {
  const { colors, spacing, typography } = useTheme();
  const opacity = useSharedValue(OPACITY[state]);
  useEffect(() => {
    opacity.set(withTiming(OPACITY[state], SMOOTH));
  }, [state, opacity]);
  const faded = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Pressable
      onPress={onPress}
      onLayout={(e) => onLayout(e.nativeEvent.layout.y)}
      accessibilityRole="button"
      accessibilityState={{ selected: state === 'current' }}
      accessibilityLiveRegion={state === 'current' ? 'polite' : 'none'}
      style={{ gap: spacing.md }}
    >
      <Animated.View style={[{ gap: spacing.xs }, faded]}>
        {label ? (
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>{label}</Text>
        ) : null}
        <Text style={[typography.title2, { color: colors.text }]}>{text}</Text>
      </Animated.View>
      {children}
    </Pressable>
  );
}

/** "02 · 4 min" */
export function stepLabel(index: number, step: RecipeStep): string {
  return `${String(index + 1).padStart(2, '0')}${step.minutes ? ` · ${step.minutes} min` : ''}`;
}

/**
 * A recipe's steps in a card that scrolls on its own, like song lyrics: the step at the upper
 * third of the card is bright and the rest are dimmed, changing as you scroll. Tap a step to
 * bring it into focus. Soft fades at the top and bottom edges.
 */
export function StepLyrics({
  steps,
  height = 420,
  background,
}: {
  steps: RecipeStep[];
  height?: number;
  background: string;
}) {
  const { spacing, radii } = useTheme();
  const scroller = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const positions = useRef<number[]>([]);
  const [focus, setFocus] = useState(0);
  const focusLine = height * 0.28;

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = event.nativeEvent.contentOffset.y + focusLine;
    let next = 0;
    positions.current.forEach((top, i) => {
      if (top !== undefined && top <= y) next = i;
    });
    if (next !== focus) {
      haptics.select();
      setFocus(next);
    }
  };

  const bringIntoFocus = (i: number) => {
    const top = positions.current[i];
    if (top === undefined) return;
    scroller.current?.scrollTo({ y: Math.max(0, top - focusLine + spacing.lg), animated: true });
  };

  return (
    <View style={{ height, borderRadius: radii.xlSoft, overflow: 'hidden', backgroundColor: background }}>
      <ScrollView
        ref={scroller}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        contentContainerStyle={{
          gap: spacing.xl,
          padding: spacing.lg,
          paddingTop: focusLine - spacing.lg,
          // room for the last step to reach the focus line
          paddingBottom: height - focusLine,
        }}
      >
        {steps.map((step, i) => (
          <LyricLine
            key={i}
            text={step.text}
            label={stepLabel(i, step)}
            state={i < focus ? 'past' : i === focus ? 'current' : 'future'}
            onPress={() => bringIntoFocus(i)}
            onLayout={(y) => {
              positions.current[i] = y;
            }}
          />
        ))}
      </ScrollView>
      {/* soft edges, so lines fade in and out instead of being cut off */}
      <LinearGradient
        pointerEvents="none"
        colors={[background, withAlpha(background, 0)]}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: spacing.xl * 2 }}
      />
      <LinearGradient
        pointerEvents="none"
        colors={[withAlpha(background, 0), background]}
        style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: spacing.xl * 2 }}
      />
    </View>
  );
}
