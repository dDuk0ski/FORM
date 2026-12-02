import { router } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';

import { Button, Card, Screen } from '@/components';
import { usePantry } from '@/hooks/usePantry';
import { useTheme } from '@/theme';

export default function PantryScreen() {
  const { colors, spacing, typography } = useTheme();
  const { data, isPending, error, refetch } = usePantry();

  return (
    <Screen title="Pantry">
      <Button
        title="Add item"
        onPress={() => router.push('/pantry-item')}
      />

      {isPending ? (
        <ActivityIndicator />
      ) : error ? (
        <Card>
          <View style={{ gap: spacing.sm }}>
            <Text style={{ color: colors.text }}>
              Could not load pantry: {error.message}
            </Text>
            <Button
              title="Retry"
              variant="secondary"
              onPress={() => refetch()}
            />
          </View>
        </Card>
      ) : data?.length ? (
        data.map((item) => (
          <Card key={item.id}>
            <View style={{ gap: spacing.xs }}>
              <Text style={[typography.label, { color: colors.text }]}>
                {item.name ?? 'Unnamed item'}
              </Text>

              {item.quantity != null || item.unit ? (
                <Text style={{ color: colors.text }}>
                  Quantity: {item.quantity ?? ''} {item.unit ?? ''}
                </Text>
              ) : null}

              {item.grams != null ? (
                <Text style={{ color: colors.text }}>
                  Weight: {item.grams} g
                </Text>
              ) : null}

              {item.category ? (
                <Text style={{ color: colors.textMuted }}>
                  Category: {item.category}
                </Text>
              ) : null}

              <Text style={{ color: colors.textMuted }}>
                {item.expiration_date
                  ? `Expires: ${new Date(`${item.expiration_date}T00:00:00`).toLocaleDateString()}`
                  : 'No expiration date'}
              </Text>
            </View>
          </Card>
        ))
      ) : (
        <Text style={{ color: colors.textMuted }}>
          Your pantry is empty. Add an item to get started.
        </Text>
      )}
    </Screen>
  );
}
