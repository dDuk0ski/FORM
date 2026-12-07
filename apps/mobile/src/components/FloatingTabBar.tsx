import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { router, type Href } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { WorkoutBar } from '@/components/WorkoutBar';
import { useWorkoutShortcut } from '@/hooks/useNextExercise';
import { useLogSavedMeal, useSavedMeals } from '@/hooks/useSavedMeals';
import { useSetWater, useWater, WATER_STEP_ML } from '@/hooks/useWater';
import { todayLocal } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import { DURATION, EASE_IN_OUT, QUICK, SMOOTH } from '@/lib/motion';
import { useTheme, withAlpha, type ColorTokens } from '@/theme';
import type { SavedMeal } from '@/types/savedMeal';

const ICONS: Record<string, { icon: SFSymbol; title: string }> = {
  index: { icon: 'house.fill', title: 'Today' },
  pantry: { icon: 'basket.fill', title: 'Pantry' },
  cook: { icon: 'fork.knife', title: 'Cook' },
  train: { icon: 'dumbbell.fill', title: 'Train' },
};

const BAR_HEIGHT = 64;
const PLUS_SIZE = 48;
const TAB_SIZE = 48;
const DOT = 5;
// The + turns 135 degrees: a plus has quarter-turn symmetry, so it lands as an x after
// a visible spin rather than a 45 degree twitch.
const PLUS_TURN = 135;
const SPIN = { duration: 280, easing: EASE_IN_OUT };

const MAX_QUICK_SAVED_MEALS = 3;

type Action = {
  label: string;
  a11y: string;
  icon: SFSymbol;
  color: keyof ColorTokens;
  go?: Href;
};

/**
 * The Figma's floating tab bar: a pill over the bottom of the screen with the tabs and a + in
 * the exact middle. A dot slides under the active tab. The + spins into an x and opens a small
 * row of things to log right above it.
 */
export function FloatingTabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const { colors, spacing, radii } = useTheme();
  const [open, setOpen] = useState(false);
  const routes = state.routes;
  const middle = Math.ceil(routes.length / 2);
  const bottomPad = Math.max(insets.bottom - 8, spacing.sm);

  // Each tab's center inside its half, and where each half starts along the bar, so the dot can
  // slide between tabs. Kept apart because children report their layout before their parents.
  const [centers, setCenters] = useState<Record<number, number>>({});
  const [halves, setHalves] = useState<{ left: number | null; right: number | null }>({
    left: null,
    right: null,
  });
  const dotX = useSharedValue(-1);
  const halfStart = state.index < middle ? halves.left : halves.right;
  const inHalf = centers[state.index];
  const activeCenter = halfStart === null || inHalf === undefined ? undefined : halfStart + inHalf;
  useEffect(() => {
    if (activeCenter === undefined) return;
    // first placement jumps; every later change slides
    dotX.set(dotX.get() < 0 ? activeCenter : withTiming(activeCenter, SMOOTH));
  }, [activeCenter, dotX]);
  const dotStyle = useAnimatedStyle(() => ({
    opacity: dotX.get() < 0 ? 0 : 1,
    transform: [{ translateX: dotX.get() - DOT / 2 }],
  }));

  const tab = (index: number) => {
    const route = routes[index]!;
    const meta = ICONS[route.name] ?? { icon: 'circle' as SFSymbol, title: route.name };
    return (
      <TabButton
        key={route.key}
        icon={meta.icon}
        title={meta.title}
        focused={state.index === index}
        onLayout={(event) => {
          const { x, width } = event.nativeEvent.layout;
          const center = x + width / 2;
          setCenters((prev) => (prev[index] === center ? prev : { ...prev, [index]: center }));
        }}
        onPress={() => {
          if (state.index !== index) haptics.select();
          navigateToTab(route.key);
        }}
      />
    );
  };

  const half = { flex: 1, flexDirection: 'row', justifyContent: 'space-around' } as const;

  return (
    <View style={{ backgroundColor: colors.surface, paddingBottom: bottomPad, paddingTop: spacing.xs }}>
      {/* the workout in progress, on every tab, right above the bar */}
      <WorkoutBar />
      <View
        style={{
          marginHorizontal: spacing.lg,
          height: BAR_HEIGHT,
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: spacing.sm,
          borderRadius: radii.pill,
          backgroundColor: colors.surface,
          shadowColor: colors.shadow,
          shadowOpacity: 0.14,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 6 },
          elevation: 10,
        }}
      >
        {/* two equal halves keep the + in the exact middle of the bar */}
        <View
          style={half}
          onLayout={(e) => {
            const left = e.nativeEvent.layout.x;
            setHalves((prev) => (prev.left === left ? prev : { ...prev, left }));
          }}
        >
          {routes.slice(0, middle).map((_, index) => tab(index))}
        </View>
        <Pressable
          onPress={() => {
            haptics.tap();
            setOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Quick add"
          accessibilityState={{ expanded: open }}
          hitSlop={6}
          style={{
            width: PLUS_SIZE,
            height: PLUS_SIZE,
            alignItems: 'center',
            justifyContent: 'center',
            // while the menu is open it draws this + itself, spinning, in the same spot
            opacity: open ? 0 : 1,
          }}
        >
          <SymbolView name="plus" size={26} weight="semibold" tintColor={colors.text} />
        </Pressable>
        <View
          style={half}
          onLayout={(e) => {
            const right = e.nativeEvent.layout.x;
            setHalves((prev) => (prev.right === right ? prev : { ...prev, right }));
          }}
        >
          {routes.slice(middle).map((_, offset) => tab(middle + offset))}
        </View>
        {/* the active-tab dot, sliding between tabs */}
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: 0,
              bottom: (BAR_HEIGHT - TAB_SIZE) / 2 + 4,
              width: DOT,
              height: DOT,
              borderRadius: DOT / 2,
              backgroundColor: colors.text,
            },
            dotStyle,
          ]}
        />
      </View>
      {open ? (
        <QuickAddMenu
          onClosed={() => setOpen(false)}
          // the + sits in the middle of the bar; these line the menu up with it
          plusBottom={bottomPad + (BAR_HEIGHT - PLUS_SIZE) / 2}
          menuBottom={bottomPad + BAR_HEIGHT + spacing.sm}
        />
      ) : null}
    </View>
  );
}

/**
 * The things you log in a day, in one row just above the +. Opening spins the + into an x and
 * fades the row up; closing plays it backwards, then unmounts. Water adds a glass right here;
 * the rest open their screen once the menu has closed.
 */
function QuickAddMenu({
  onClosed,
  plusBottom,
  menuBottom,
}: {
  onClosed: () => void;
  plusBottom: number;
  menuBottom: number;
}) {
  const { colors, spacing, radii, typography } = useTheme();
  const workout = useWorkoutShortcut();
  const today = todayLocal();
  const water = useWater(today);
  const setWater = useSetWater(today);
  // The first three saved meals sit above the row: one tap logs the whole meal.
  const savedMeals = (useSavedMeals().data ?? []).slice(0, MAX_QUICK_SAVED_MEALS);
  const logSavedMeal = useLogSavedMeal();
  const [closing, setClosing] = useState(false);

  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(withTiming(1, SPIN));
  }, [progress]);

  const close = (then?: () => void) => {
    if (closing) return;
    setClosing(true);
    const done = () => {
      onClosed();
      then?.();
    };
    progress.set(
      withTiming(0, { duration: DURATION.base, easing: EASE_IN_OUT }, (finished) => {
        if (finished) runOnJS(done)();
      }),
    );
  };

  const backdrop = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const row = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: (1 - progress.get()) * 14 }, { scale: 0.96 + progress.get() * 0.04 }],
  }));
  const plus = useAnimatedStyle(() => ({ transform: [{ rotate: `${progress.get() * PLUS_TURN}deg` }] }));

  const actions: Action[] = [
    { label: 'Meal', a11y: 'Log meal', icon: 'fork.knife', color: 'quickLogMeal', go: '/log-food' },
    { label: 'Weigh in', a11y: 'Log weigh in', icon: 'scalemass.fill', color: 'quickLogWeighIn', go: '/weigh-in' },
    { label: 'Workout', a11y: 'Log workout', icon: 'dumbbell.fill', color: 'quickLogWorkout', go: workout },
    { label: 'Check in', a11y: 'Log check in', icon: 'heart.fill', color: 'readiness', go: '/readiness-checkin' },
    { label: 'Water', a11y: 'Add a glass of water', icon: 'drop.fill', color: 'water' },
  ];

  const pick = (action: Action) => {
    if (action.go) {
      haptics.select();
      const go = action.go;
      close(() => router.push(go));
    } else {
      haptics.success();
      setWater.mutate((water.data ?? 0) + WATER_STEP_ML);
      close();
    }
  };

  const logMeal = (meal: SavedMeal) => {
    haptics.success();
    logSavedMeal.mutate({ saved: meal });
    close();
  };

  return (
    <Modal transparent visible animationType="none" onRequestClose={() => close()}>
      <Animated.View style={[{ flex: 1 }, backdrop]}>
        <Pressable
          accessibilityLabel="Close quick add"
          onPress={() => close()}
          style={{ flex: 1, backgroundColor: withAlpha(colors.shadow, 0.18) }}
        />
      </Animated.View>
      <Animated.View
        style={[
          { position: 'absolute', bottom: menuBottom, alignSelf: 'center', alignItems: 'center', gap: spacing.sm },
          row,
        ]}
      >
        {savedMeals.length > 0 ? (
          <View style={{ flexDirection: 'row', gap: spacing.xs }}>
            {savedMeals.map((meal) => (
              <Pressable
                key={meal.id}
                onPress={() => logMeal(meal)}
                disabled={closing}
                accessibilityRole="button"
                accessibilityLabel={`Log saved meal ${meal.name}`}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.xs,
                  maxWidth: 132,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm,
                  borderRadius: radii.pill,
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.cardBorder,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <SymbolView name="bookmark.fill" size={12} tintColor={colors.quickLogMeal} />
                <Text
                  numberOfLines={1}
                  style={[typography.caption, { flexShrink: 1, color: colors.text, fontWeight: '600' }]}
                >
                  {meal.name}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <View
          style={[
            {
              flexDirection: 'row',
              gap: spacing.xs,
              padding: spacing.sm,
              borderRadius: radii.xlSoft,
              backgroundColor: colors.surface,
              // a hairline so the row still reads against the dimmed screen in dark mode
              borderWidth: 1,
              borderColor: colors.cardBorder,
              shadowColor: colors.shadow,
              shadowOpacity: 0.16,
              shadowRadius: 14,
              shadowOffset: { width: 0, height: 4 },
            },
          ]}
        >
          {actions.map((action) => (
            <Pressable
              key={action.label}
              onPress={() => pick(action)}
              disabled={closing}
              accessibilityRole="button"
              accessibilityLabel={action.a11y}
              style={({ pressed }) => ({
                width: 64,
                alignItems: 'center',
                gap: spacing.xs,
                paddingVertical: spacing.xs,
                borderRadius: radii.md,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors[action.color],
                }}
              >
                <SymbolView name={action.icon} size={18} tintColor={colors.onQuickLog} />
              </View>
              <Text
                numberOfLines={1}
                style={[typography.caption, { color: colors.text, fontWeight: '600' }]}
              >
                {action.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </Animated.View>
      {/* the bar's + again, exactly where it sits, spinning into an x */}
      <Pressable
        onPress={() => close()}
        accessibilityRole="button"
        accessibilityLabel="Close quick add"
        hitSlop={6}
        style={{
          position: 'absolute',
          bottom: plusBottom,
          alignSelf: 'center',
          width: PLUS_SIZE,
          height: PLUS_SIZE,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Animated.View style={plus}>
          <SymbolView name="plus" size={26} weight="semibold" tintColor={colors.text} />
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

function TabButton({
  icon,
  title,
  focused,
  onPress,
  onLayout,
}: {
  icon: SFSymbol;
  title: string;
  focused: boolean;
  onPress: () => void;
  onLayout: (event: LayoutChangeEvent) => void;
}) {
  const { colors } = useTheme();
  const on = useSharedValue(focused ? 1 : 0);
  const pop = useSharedValue(1);
  useEffect(() => {
    on.set(withTiming(focused ? 1 : 0, SMOOTH));
    // a small lift when a tab becomes active, settling without overshoot
    if (focused) pop.set(withSequence(withTiming(1.14, QUICK), withTiming(1, SMOOTH)));
  }, [focused, on, pop]);
  const iconStyle = useAnimatedStyle(() => ({
    opacity: 0.55 + on.get() * 0.45,
    transform: [{ scale: pop.get() * (1 + on.get() * 0.06) }, { translateY: -on.get() * 3 }],
  }));
  return (
    <Pressable
      onPress={onPress}
      onLayout={onLayout}
      accessibilityRole="tab"
      accessibilityLabel={title}
      accessibilityState={{ selected: focused }}
      hitSlop={6}
      style={{ width: TAB_SIZE, height: TAB_SIZE, alignItems: 'center', justifyContent: 'center' }}
    >
      <Animated.View style={iconStyle}>
        <SymbolView name={icon} size={22} tintColor={focused ? colors.text : colors.textMuted} />
      </Animated.View>
    </Pressable>
  );
}
