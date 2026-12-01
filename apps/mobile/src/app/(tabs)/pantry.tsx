import { router } from 'expo-router';

import { Button, Screen } from '@/components';

// Pantry: what food the user has at home.
// TODO(Pantry): list pantry_items (food name, quantity_g, display_unit,
// expires_on, opened) from Supabase, soonest expiry first.
// TODO(Pantry): add an item by food search or barcode, with quantity and
// expiry date. Barcode lookup goes through the server (Open Food Facts, cached in `foods`).
// Receipt scanning: /scan-receipt reads the receipt on the phone (Vision OCR + the on-device
// model) and adds the items the user ticks.
export default function PantryScreen() {
  return (
    <Screen title="Pantry">
      <Button title="Add item" onPress={() => router.push('/pantry-item')} />
      <Button
        title="Scan receipt"
        variant="secondary"
        onPress={() => router.push('/scan-receipt')}
      />
    </Screen>
  );
}
