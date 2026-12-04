import { Text, View } from 'react-native';

import { BODY_METRICS_DATA_SOURCE } from '@/api/bodyMetrics';
import { Pill } from '@/components';
import { useTheme } from '@/theme';

/** Tells the person weigh-ins are only on this device. Renders nothing in real mode. */
export function BodyDataSourceNotice() {
  const { colors, spacing, typography } = useTheme();
  if (BODY_METRICS_DATA_SOURCE !== 'mock') {
    return null;
  }
  return (
    <View style={{ gap: spacing.xs }}>
      <Pill label="Sample data" tone="warning" />
      <Text style={[typography.caption, { color: colors.textMuted }]}>
        Your weigh-ins are saved on this device only, not to your account.
      </Text>
    </View>
  );
}
