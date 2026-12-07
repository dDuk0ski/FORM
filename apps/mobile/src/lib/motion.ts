import {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  type WithTimingConfig,
} from 'react-native-reanimated';

// One calm motion language for the whole app: ease-out curves, short durations and no
// overshoot. Use these instead of springs; springs on layout and entrances read as bouncy and,
// on lists that refetch, as jitter.

/** Fast start, gentle stop, never past the target. */
export const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
/** For things that move both ways (a pill sliding, a value changing). */
export const EASE_IN_OUT = Easing.bezier(0.65, 0, 0.35, 1);

export const DURATION = { quick: 140, base: 220, slow: 320 } as const;

/** Taps and small state changes. */
export const QUICK: WithTimingConfig = { duration: DURATION.quick, easing: EASE_OUT };
/** Most movement: a pill sliding, a tile filling, a tab settling. */
export const SMOOTH: WithTimingConfig = { duration: DURATION.base, easing: EASE_IN_OUT };
/** Bigger moves, like a ring sweeping to a new value. */
export const SLOW: WithTimingConfig = { duration: DURATION.slow, easing: EASE_OUT };

/** Rows moving when the list around them changes. */
export const layoutMotion = LinearTransition.duration(DURATION.base).easing(EASE_IN_OUT);

/** A card or row arriving: fades in while rising a little. */
export function enterUp(delay = 0) {
  return FadeInDown.duration(DURATION.base).easing(EASE_OUT).delay(delay);
}

/** Something arriving in place. */
export function enterFade(delay = 0) {
  return FadeIn.duration(DURATION.base).easing(EASE_OUT).delay(delay);
}

/** Something leaving. */
export const exitFade = FadeOut.duration(DURATION.quick);
