import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { router } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { PressableScale } from '@/components/motion';
import { haptics } from '@/lib/haptics';
import { useTheme } from '@/theme';

const ICONS: Record<string, { icon: SFSymbol; title: string }> = {
  index: { icon: 'house.fill', title: 'Today' },
  pantry: { icon: 'basket.fill', title: 'Pantry' },
  cook: { icon: 'fork.knife', title: 'Cook' },
  train: { icon: 'dumbbell.fill', title: 'Train' },
  profile: { icon: 'person.crop.circle', title: 'Profile' },
};

/**
 * The Figma's floating tab bar: a white pill over the bottom of the screen with the tabs and a
 * round + in the middle that opens Quick add (meal, weigh-in, workout, water, check-in).
 */
export function FloatingTabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const { colors, spacing, radii } = useTheme();
  const routes = state.routes;
  const middle = Math.ceil(routes.length / 2);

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

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        paddingBottom: Math.max(insets.bottom - 8, spacing.sm),
        paddingTop: spacing.xs,
      }}
    >
      <View
        style={{
          marginHorizontal: spacing.lg,
          height: 64,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-around',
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
        {routes.slice(0, middle).map((_, index) => tab(index))}
        <PressableScale
          haptic
          scale={0.88}
          onPress={() => router.push('/quick-add')}
          accessibilityRole="button"
          accessibilityLabel="Quick add"
          style={{
            width: 52,
            height: 52,
            borderRadius: 26,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.text,
          }}
        >
          <SymbolView name="plus" size={22} weight="bold" tintColor={colors.surface} />
        </PressableScale>
        {routes.slice(middle).map((_, offset) => tab(middle + offset))}
      </View>
    </View>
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
