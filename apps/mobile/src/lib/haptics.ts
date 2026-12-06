import * as Haptics from 'expo-haptics';

// Small, named haptics so screens say what happened, not which iOS pattern plays. They never
// throw: a missing Taptic Engine (simulator, older build) just means no buzz.
const safe = (run: () => Promise<void>) => () => {
  run().catch(() => undefined);
};

export const haptics = {
  /** A pill, tab or wheel step changed. */
  select: safe(() => Haptics.selectionAsync()),
  /** A light tap: a card or button pressed. */
  tap: safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** A heavier tick: a round number on a wheel. */
  bump: safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  /** Something was saved: food eaten, a set logged, a workout finished. */
  success: safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  /** Something failed. */
  error: safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};
