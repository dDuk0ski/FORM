import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { Button, Card } from '@/components';
import { useTheme } from '@/theme';

/** Body tracking actions on Profile. More buttons (e.g. progress photos) go in the row list. */
export function BodyActions() {
  const { colors, spacing, typography } = useTheme();
  return (
    <Card variant="soft">
      <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
        Body
      </Text>
      <View style={{ gap: spacing.sm }}>
        <Button title="Log weigh-in" variant="soft" onPress={() => router.push('/weigh-in')} />
        <Button
          title="View progress"
          variant="softOutline"
          onPress={() => router.push('/progress')}
        />
      </View>
    </Card>
  );
}
