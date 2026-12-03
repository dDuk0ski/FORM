import { router } from 'expo-router';

import { FoodSheetScreen } from '@/components/food';

export default function RecipeGeneratorScreen() {
  return (
    <FoodSheetScreen
      title="Recipe Generator"
      tint="headerAddFood"
      onBack={() => router.back()}
      subtitle={null}
    />
  );
}
