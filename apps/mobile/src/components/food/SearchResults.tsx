import { Text, View } from 'react-native';

import { Button, EmptyState, ErrorState, LoadingState } from '@/components';
import { useFoodSearch } from '@/hooks/useFoodSearch';
import { errorMessage } from '@/lib/errors';
import { MIN_QUERY_LENGTH, normalizeQuery } from '@/lib/foodSearch';
import { useTheme } from '@/theme';
import type { Food } from '@/types/food';

import { FoodCard } from './FoodCard';

type SearchResultsProps = {
  /** The text to search for (debounce it before passing it in). */
  query: string;
  onSelect: (food: Food) => void;
  /**
   * Shows "Create a food" under the hint and under "No foods found", for when the food is not
   * in the database. Gets the typed query, to pre-fill the name.
   */
  onCreateFood?: (query: string) => void;
};

/** Search results with every state: too short, loading, error, no matches, and matches. */
export function SearchResults({ query, onSelect, onCreateFood }: SearchResultsProps) {
  const { colors, spacing, typography } = useTheme();
  const search = useFoodSearch(query);
  const normalized = normalizeQuery(query);

  const createButton = onCreateFood ? (
    <Button
      title="Create a food"
      variant="softOutline"
      accessibilityLabel="Create a food that isn’t listed"
      onPress={() => onCreateFood(query.trim())}
    />
  ) : null;

  if (normalized.length < MIN_QUERY_LENGTH) {
    return (
      <View style={{ gap: spacing.md }}>
        <EmptyState
          title="Search for a food"
          message={`Enter at least ${MIN_QUERY_LENGTH} letters, like “banana” or “oats”.`}
        />
        {createButton}
      </View>
    );
  }
  if (search.isLoading) {
    return <LoadingState label="Searching…" />;
  }
  if (search.isError) {
    return (
      <ErrorState
        title="Search failed"
        message={errorMessage(search.error, 'Check your connection and try again.')}
        onRetry={() => void search.refetch()}
      />
    );
  }

  const foods = search.data ?? [];
  if (foods.length === 0) {
    return (
      <View style={{ gap: spacing.md }}>
        <EmptyState
          title="No foods found"
          message={
            onCreateFood
              ? `Nothing matches “${query.trim()}”. Check the spelling, or create it from its label.`
              : `Nothing matches “${query.trim()}”. Check the spelling or try a simpler word.`
          }
        />
        {createButton}
      </View>
    );
  }
  return (
    <View style={{ gap: spacing.md }}>
      <Text
        accessibilityLiveRegion="polite"
        style={[typography.label, { color: colors.textMuted, textAlign: 'right' }]}
      >
        {foods.length === 1 ? '1 result' : `${foods.length} results`}
      </Text>
      {foods.map((food) => (
        <FoodCard key={food.id} food={food} onPress={onSelect} />
      ))}
    </View>
  );
}
