
import { ActivityIndicator, Text, View } from 'react-native';

import { Button, Card, Screen } from '@/components';
import { useGapCloser } from '@/hooks/useGapCloser';
import { usePredictMeal } from '@/hooks/usePredictMeal';
import { nowUtcIso } from '@/lib/dates';
import { useTheme } from '@/theme';

export default function CookScreen() {
  const { colors, spacing, typography } = useTheme();

  const predictions = usePredictMeal({
    at: nowUtcIso(),
    limit: 5,
  });

  const gapCloser = useGapCloser();

  function loadSuggestions() {
    gapCloser.mutate({
      max_items: 5,
      exclude_food_ids: [],
    });
  }

  return (
    <Screen title="Cook">
      <Card>
        <Text style={[typography.label, { color: colors.text }]}>
          Meal Predictions
        </Text>

        {predictions.isPending ? (
          <ActivityIndicator />
        ) : predictions.error ? (
          <Text style={{ color: colors.text }}>
            Could not load predictions: {predictions.error.message}
          </Text>
        ) : predictions.data?.predictions.length ? (
          predictions.data.predictions.map((meal, index) => (
            <View key={`${meal.label}-${index}`} style={{ gap: spacing.xs }}>
              <Text style={{ color: colors.text, fontWeight: '600' }}>
                {meal.label}
              </Text>
              <Text style={{ color: colors.textMuted }}>
                Confidence: {Math.round(meal.confidence * 100)}%
              </Text>
              <Text style={{ color: colors.textMuted }}>
                {meal.items.length} food items
              </Text>
            </View>
          ))
        ) : (
          <Text style={{ color: colors.textMuted }}>
            No meal predictions available.
          </Text>
        )}
      </Card>

      <Card>
        <Text style={[typography.label, { color: colors.text }]}>
          Meal Suggestions
        </Text>

        <Button
          title={gapCloser.isPending ? 'Loading...' : 'Get suggestions'}
          onPress={loadSuggestions}
          disabled={gapCloser.isPending}
        />

        {gapCloser.error ? (
          <Text style={{ color: colors.text }}>
            {gapCloser.error.message}
          </Text>
        ) : null}

        {gapCloser.data?.suggestions.map((suggestion) => (
          <View key={suggestion.rank} style={{ gap: spacing.xs }}>
            <Text style={{ color: colors.text }}>
              Suggestion {suggestion.rank}
            </Text>
            <Text style={{ color: colors.textMuted }}>
              {suggestion.items.map((item) => item.name).join(', ')}
            </Text>
            <Text style={{ color: colors.textMuted }}>
              {suggestion.reason}
            </Text>
          </View>
        ))}
      </Card>
    </Screen>
  );
}
