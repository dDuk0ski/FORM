import { Text, View } from 'react-native';

import { useTheme } from '@/theme';

// The date and "Today". Profile has its own tab, so there is no avatar button here.
export function TodayHeader({ dateLabel }: { dateLabel: string }) {
  const { colors, typography } = useTheme();
  return (
    <View>
      <Text style={[typography.label, { color: colors.textSecondary }]}>{dateLabel}</Text>
      <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
        Today
      </Text>
    </View>
  );
}
