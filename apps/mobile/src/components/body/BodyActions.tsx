import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { Button, Card } from '@/components';
import { useTheme } from '@/theme';

/** Opens the Weigh in modal. Used on the Body card and the Profile tab's Weight card. */
export function LogWeighInButton() {
  return <Button title="Log weigh-in" variant="soft" onPress={() => router.push('/weigh-in')} />;
}

/** Opens the Progress modal. Used on the Body card and the Profile tab's Progress card. */
export function ViewProgressButton() {
  return (
    <Button title="View progress" variant="softOutline" onPress={() => router.push('/progress')} />
  );
}

/**
 * Body tracking actions. More buttons (Mason's readiness check-in, progress photos) go in the
 * row list.
 */
export function BodyActions() {
  const { colors, spacing, typography } = useTheme();
  return (
    <Card variant="soft">
      <Text accessibilityRole="header" style={[typography.sectionTitle, { color: colors.text }]}>
        Body
      </Text>
      <View style={{ gap: spacing.sm }}>
        <LogWeighInButton />
        <ViewProgressButton />
      </View>
    </Card>
  );
}
