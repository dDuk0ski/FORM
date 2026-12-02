
import { router } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';

import { Button, Card, Screen } from '@/components';
import { useReadiness } from '@/hooks/useReadiness';
import { useTheme } from '@/theme';

export default function TrainScreen() {
  const { colors, spacing, typography } = useTheme();
  const { data, isPending, error, refetch } = useReadiness();

  return (
    <Screen title="Train">
      <Card>
        <Text style={[typography.label, { color: colors.text }]}>
          Readiness
        </Text>

        {isPending ? (
          <ActivityIndicator />
        ) : error ? (
          <View style={{ gap: spacing.sm }}>
            <Text style={{ color: colors.text }}>
              Could not load readiness: {error.message}
            </Text>
            <Button title="Retry" variant="secondary" onPress={() => refetch()} />
          </View>
        ) : data ? (
          <View style={{ gap: spacing.sm }}>
            <Text style={[typography.title, { color: colors.primary }]}>
              {data.score}
            </Text>
            <Text style={{ color: colors.text }}>
              {data.advice}
            </Text>
            {data.stub ? (
              <Text style={{ color: colors.textMuted }}>
                Placeholder recommendation
              </Text>
            ) : null}
          </View>
        ) : null}
      </Card>

      <Button
        title="Start workout"
        onPress={() => router.push('/workout-logger')}
      />
    </Screen>
  );
}
