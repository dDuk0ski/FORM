import { Text, View } from 'react-native';

import { BODY_METRICS_DATA_SOURCE } from '@/api/bodyMetrics';
import { FOOD_DATA_SOURCE } from '@/api/foods';
import { Pill } from '@/components';
import { useTheme } from '@/theme';

/** Tells the person this screen's data is only on this device. Nothing in real mode. */
export function ProgressDataSourceNotice() {
  const { colors, spacing, typography } = useTheme();
  if (BODY_METRICS_DATA_SOURCE !== 'mock' && FOOD_DATA_SOURCE !== 'mock') {
    return null;
  }
  return (
    <View style={{ gap: spacing.xs }}>
      <Pill label="Sample data" tone="warning" />
      <Text style={[typography.caption, { color: colors.textMuted }]}>
        Your weigh-ins and food log are saved on this device only, not to your account.
      </Text>
    </View>
  );
}
