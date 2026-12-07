import { router, useLocalSearchParams } from 'expo-router';

import { Button, EmptyState, ErrorState, LoadingState } from '@/components';
import { DataSourceNotice, FoodLogForm, FoodSheetScreen, ScanOutcome } from '@/components/food';
import { useFood } from '@/hooks/useFoodSearch';
import { errorMessage } from '@/lib/errors';
import { parseMeal } from '@/lib/nutrition';
import type { LogSource } from '@/types/food';

// Pick a serving and amount for one food, then add it to today's log.
// Open with router.push({ pathname: '/food-detail', params: { id } }). The scanner adds
// `source: 'barcode'` so the saved log records how the food was found; without it the log
// says 'manual', as before. `meal` (from Log food's meal "+") preselects that meal.
// A scanned food also offers "Add to pantry" and "Log 1 serving, put the rest away"
// (ScanOutcome); `packageG` carries the package size in case the food is reloaded without it.
export default function FoodDetailModal() {
  const params = useLocalSearchParams<{ id?: string; source?: string; meal?: string; packageG?: string }>();
  const id = typeof params.id === 'string' ? params.id : undefined;
  const source: LogSource | undefined = params.source === 'barcode' ? 'barcode' : undefined;
  const meal = parseMeal(params.meal);
  const food = useFood(id);
  const paramPackage = Number(params.packageG);
  const scanned =
    food.data && source === 'barcode'
      ? {
          ...food.data,
          package_g: food.data.package_g ?? (paramPackage > 0 ? paramPackage : null),
        }
      : null;

  return (
    <FoodSheetScreen title="Add food" tint="headerAddFood" onBack={() => router.back()}>
      <DataSourceNotice />
      {/* A food already on screen stays there even if a background refetch fails. */}
      {scanned ? (
        <ScanOutcome key={scanned.id} food={scanned} initialMeal={meal} />
      ) : food.data ? (
        <FoodLogForm key={food.data.id} food={food.data} source={source} initialMeal={meal} />
      ) : food.isLoading ? (
        <LoadingState label="Loading food…" />
      ) : food.isError ? (
        <ErrorState
          title="Couldn't load this food"
          message={errorMessage(food.error, 'Go back and try again.')}
          onRetry={() => void food.refetch()}
        />
      ) : (
        <EmptyState
          title="Food not found"
          message="This food isn’t available. Go back and search again."
        />
      )}
      <Button title="Back to search" variant="softOutline" onPress={() => router.back()} />
    </FoodSheetScreen>
  );
}
