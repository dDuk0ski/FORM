import { InputAccessoryView, Keyboard, Platform, Pressable, Text, View } from 'react-native';

import { useTheme } from '@/theme';

/** Give a numeric TextInput `inputAccessoryViewID={NUMBER_PAD_DONE}` to get the Done bar. */
export const NUMBER_PAD_DONE = 'number-pad-done';

/**
 * iOS number pads have no return key, so there is no way to close them. This is the bar with a
 * Done button that sits on top of them; it is mounted once, in the root layout.
 */
export function NumberPadDone() {
  const { colors, spacing, typography } = useTheme();
  if (Platform.OS !== 'ios') return null;
  return (
    <InputAccessoryView nativeID={NUMBER_PAD_DONE}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'flex-end',
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.sm,
          backgroundColor: colors.surfaceMuted,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        }}
      >
        <Pressable
          onPress={() => Keyboard.dismiss()}
          accessibilityRole="button"
          accessibilityLabel="Done"
          hitSlop={10}
        >
          <Text style={[typography.body, { color: colors.link, fontWeight: '700' }]}>Done</Text>
        </Pressable>
      </View>
    </InputAccessoryView>
  );
}
