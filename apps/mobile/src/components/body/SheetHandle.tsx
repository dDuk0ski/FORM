import { View } from 'react-native';

import { useTheme } from '@/theme';

/**
 * The short bar at the top of the weigh-in sheet, from the frame. Decorative only: the
 * screen is an iOS modal, which already closes with a swipe down.
 */
export function SheetHandle() {
  const { colors, spacing, radii } = useTheme();
  return (
    <View
      testID="sheet-handle"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        alignSelf: 'center',
        width: 40,
        height: 5,
        // Sits in the sheet's top padding, close to the rounded edge.
        marginTop: -spacing.md,
        borderRadius: radii.pill,
        backgroundColor: colors.sheetHandle,
      }}
    />
  );
}
