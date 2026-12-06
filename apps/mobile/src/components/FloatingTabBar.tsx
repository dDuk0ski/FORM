import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { router, type Href } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { useWorkoutShortcut } from '@/hooks/useNextExercise';
import { useSetWater, useWater, WATER_STEP_ML } from '@/hooks/useWater';
import { todayLocal } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import { useTheme, withAlpha, type ColorTokens } from '@/theme';

const ICONS: Record<string, { icon: SFSymbol; title: string }> = {
  index: { icon: 'house.fill', title: 'Today' },
  pantry: { icon: 'basket.fill', title: 'Pantry' },
  cook: { icon: 'fork.knife', title: 'Cook' },
  train: { icon: 'dumbbell.fill', title: 'Train' },
  profile: { icon: 'person.crop.circle', title: 'Profile' },
};

const BAR_HEIGHT = 64;
const PLUS_SIZE = 48;

type Action = {
  label: string;
  a11y: string;
  icon: SFSymbol;
  color: keyof ColorTokens;
  go?: Href;
};

/**
 * The Figma's floating tab bar: a pill over the bottom of the screen with the tabs and a + in
 * the exact middle. The + opens a small row of things to log right above it.
 */
export function FloatingTabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const { colors, spacing, radii } = useTheme();
  const [open, setOpen] = useState(false);
  const routes = state.routes;
  const middle = Math.ceil(routes.length / 2);
  const bottomPad = Math.max(insets.bottom - 8, spacing.sm);

  const tab = (index: number) => {
    const route = routes[index]!;
    const meta = ICONS[route.name] ?? { icon: 'circle' as SFSymbol, title: route.name };
    return (
      <TabButton
        key={route.key}
        icon={meta.icon}
        title={meta.title}
        focused={state.index === index}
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
        <View style={half}>{routes.slice(0, middle).map((_, index) => tab(index))}</View>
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
            // the menu draws an × in this spot while it is open
            opacity: open ? 0 : 1,
          }}
        >
          <SymbolView name="plus" size={26} weight="semibold" tintColor={colors.text} />
        </Pressable>
        <View style={half}>
          {routes.slice(middle).map((_, offset) => tab(middle + offset))}
        </View>
      </View>
      {open ? (
        <QuickAddMenu
          onClose={() => setOpen(false)}
          // the + sits in the middle of the bar; these line the menu up with it
          plusBottom={bottomPad + (BAR_HEIGHT - PLUS_SIZE) / 2}
          menuBottom={bottomPad + BAR_HEIGHT + spacing.sm}
        />
      ) : null}
    </View>
  );
}

/**
 * The things you log in a day, in one row just above the +. The + turns into an × in place;
 * tapping outside closes it. Water adds a glass right here; the rest open their screen.
 */
function QuickAddMenu({
  onClose,
  plusBottom,
  menuBottom,
}: {
  onClose: () => void;
  plusBottom: number;
  menuBottom: number;
}) {
  const { colors, spacing, radii, typography } = useTheme();
  const workout = useWorkoutShortcut();
  const today = todayLocal();
  const water = useWater(today);
  const setWater = useSetWater(today);

  const actions: Action[] = [
    { label: 'Meal', a11y: 'Log meal', icon: 'fork.knife', color: 'quickLogMeal', go: '/log-food' },
    { label: 'Weigh in', a11y: 'Log weigh in', icon: 'scalemass.fill', color: 'quickLogWeighIn', go: '/weigh-in' },
    { label: 'Workout', a11y: 'Log workout', icon: 'dumbbell.fill', color: 'quickLogWorkout', go: workout },
    { label: 'Check in', a11y: 'Log check in', icon: 'heart.fill', color: 'readiness', go: '/readiness-checkin' },
    { label: 'Water', a11y: 'Add a glass of water', icon: 'drop.fill', color: 'water' },
  ];

  const pick = (action: Action) => {
    onClose();
    if (action.go) {
      haptics.select();
      router.push(action.go);
    } else {
      haptics.success();
      setWater.mutate((water.data ?? 0) + WATER_STEP_ML);
    }
  };

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <Animated.View entering={FadeIn.duration(120)} style={{ flex: 1 }}>
        <Pressable
          accessibilityLabel="Close quick add"
          onPress={onClose}
          style={{ flex: 1, backgroundColor: withAlpha(colors.shadow, 0.18) }}
        />
      </Animated.View>
      <Animated.View
        entering={FadeInDown.duration(160)}
        style={{
          position: 'absolute',
          bottom: menuBottom,
          alignSelf: 'center',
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
        }}
      >
        {actions.map((action) => (
          <Pressable
            key={action.label}
            onPress={() => pick(action)}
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
      </Animated.View>
      {/* the + again, as an ×, exactly where it sits in the bar */}
      <Pressable
        onPress={onClose}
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
        <SymbolView name="xmark" size={22} weight="semibold" tintColor={colors.text} />
      </Pressable>
    </Modal>
  );
}

function TabButton({
  icon,
  title,
  focused,
  onPress,
}: {
  icon: SFSymbol;
  title: string;
  focused: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const on = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    on.set(withSpring(focused ? 1 : 0, { damping: 14, stiffness: 240 }));
  }, [focused, on]);
  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + on.get() * 0.12 }, { translateY: -on.get() * 2 }],
  }));
  const dot = useAnimatedStyle(() => ({ opacity: on.get(), transform: [{ scale: on.get() }] }));
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityLabel={title}
      accessibilityState={{ selected: focused }}
      hitSlop={6}
      style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', gap: 4 }}
    >
      <Animated.View style={iconStyle}>
        <SymbolView name={icon} size={22} tintColor={focused ? colors.text : colors.textMuted} />
      </Animated.View>
      {/* the Figma's dot under the active tab */}
      <Animated.View
        style={[{ width: 5, height: 5, borderRadius: 3, backgroundColor: colors.text }, dot]}
      />
    </Pressable>
  );
}
