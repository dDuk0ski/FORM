import { Text, View } from 'react-native';

import { BODY_METRICS_DATA_SOURCE } from '@/api/bodyMetrics';
import { PROFILE_DATA_SOURCE } from '@/api/profile';
import { Pill } from '@/components';
import { useTheme } from '@/theme';

/** Tells the person their profile and weigh-ins are only on this device. Nothing in real mode. */
export function ProfileDataSourceNotice() {
  const { colors, spacing, typography } = useTheme();
  if (PROFILE_DATA_SOURCE !== 'mock' && BODY_METRICS_DATA_SOURCE !== 'mock') {
    return null;
  }
  return (
    <View style={{ gap: spacing.xs }}>
      <Pill label="Sample data" tone="warning" />
      <Text style={[typography.caption, { color: colors.textMuted }]}>
        Your goal, units and weigh-ins are saved on this device only, not to your account.
      </Text>
    </View>
  );
}
