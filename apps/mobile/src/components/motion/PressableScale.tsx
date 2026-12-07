import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type AnimatedProps,
} from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';
import { QUICK, SMOOTH } from '@/lib/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type PressableScaleProps = Omit<PressableProps, 'style' | 'children'> &
  Pick<AnimatedProps<PressableProps>, 'entering' | 'exiting' | 'layout'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** How far it shrinks while held. Big cards want less than small buttons. */
  scale?: number;
  /** Play a light tap when pressed. */
  haptic?: boolean;
};

/** A Pressable that sinks a little while held and eases back, instead of dimming. */
export function PressableScale({
  children,
  style,
  scale = 0.97,
  haptic = false,
  onPressIn,
  onPressOut,
  onPress,
  ...rest
}: PressableScaleProps) {
  const pressed = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: pressed.get() }] }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(event) => {
        pressed.set(withTiming(scale, QUICK));
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        pressed.set(withTiming(1, SMOOTH));
        onPressOut?.(event);
      }}
      onPress={(event) => {
        if (haptic) haptics.tap();
        onPress?.(event);
      }}
      style={[style, animated]}
    >
      {children}
    </AnimatedPressable>
  );
}
