import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Button } from '@/components';
import { BarcodeScanner, scannerColors } from '@/components/scanner';
import { useBarcodeLookup } from '@/hooks/useBarcodeLookup';
import { errorMessage } from '@/lib/errors';
import { useTheme } from '@/theme';

// scan a barcode for the pantry sheet. food goes back to the sheet (as scannedFoodId) instead of opening food detail
export default function PantryScanScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const lookup = useBarcodeLookup();
  const [lastCode, setLastCode] = useState<string | null>(null);
  const { spacing, typography } = useTheme();

  const lookUp = (code: string) => {
    setLastCode(code);
    lookup.mutate(code, {
      onSuccess: (food) => {
        if (!food) return;
        // id keeps the sheet on the item being edited. the lookup already cached the food
        router.dismissTo({
          pathname: '/pantry-item',
          params: id ? { id, scannedFoodId: food.id } : { scannedFoodId: food.id },
        });
      },
    });
  };

  const text = [typography.body, { color: scannerColors.onCamera, textAlign: 'center' as const }];
  const heading = [
    typography.heading,
    { color: scannerColors.onCamera, textAlign: 'center' as const },
  ];

  let status: ReactNode = null;
  if (lookup.isPending) {
    status = (
      <View accessibilityLiveRegion="polite" style={{ alignItems: 'center', gap: spacing.sm }}>
        <ActivityIndicator color={scannerColors.onCamera} />
        <Text style={text}>Looking up {lastCode}…</Text>
      </View>
    );
  } else if (lookup.isError) {
    status = (
      <View accessibilityRole="alert" style={{ gap: spacing.sm }}>
        <Text style={heading}>Couldn’t look up this barcode</Text>
        <Text style={text}>{errorMessage(lookup.error)}</Text>
        <Button title="Retry" variant="soft" onPress={() => lastCode && lookUp(lastCode)} />
        <Button title="Scan again" variant="softOutline" onPress={() => lookup.reset()} />
        <Button title="Type the name instead" variant="softOutline" onPress={() => router.back()} />
      </View>
    );
  } else if (lookup.isSuccess && lookup.data === null) {
    status = (
      <View accessibilityLiveRegion="polite" style={{ gap: spacing.sm }}>
        <Text style={heading}>We couldn’t find that product</Text>
        <Text style={text}>No match for {lastCode}. Add it yourself from its label.</Text>
        <Button
          title="Create a food"
          variant="soft"
          onPress={() =>
            lastCode &&
            router.replace({
              pathname: '/create-food',
              params: id
                ? { barcode: lastCode, then: 'pantry', pantryId: id }
                : { barcode: lastCode, then: 'pantry' },
            })
          }
        />
        <Button title="Scan again" variant="softOutline" onPress={() => lookup.reset()} />
        <Button title="Type the name instead" variant="softOutline" onPress={() => router.back()} />
      </View>
    );
  } else if (lookup.isSuccess && lookup.data) {
    status = <Text style={text}>Found {lookup.data.name}. Adding…</Text>;
  }

  return (
    <BarcodeScanner
      title="Scan to add"
      onScanned={lookUp}
      onBack={() => router.back()}
      active={lookup.isIdle}
    >
      {status}
    </BarcodeScanner>
  );
}
