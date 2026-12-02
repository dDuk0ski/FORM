import { useState } from 'react';
import { router } from 'expo-router';
import { Text, TextInput, View } from 'react-native';

import { Button, Card, Screen } from '@/components';
import { useAddPantryItem } from '@/hooks/usePantry';
import { useTheme } from '@/theme';

export default function PantryItemScreen() {
  const { colors, spacing, typography } = useTheme();
  const addItem = useAddPantryItem();

  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('');
  const [category, setCategory] = useState('');
  const [grams, setGrams] = useState('');
  const [expirationDate, setExpirationDate] = useState('');
  const [validationError, setValidationError] = useState('');

  async function handleSave() {
    const trimmedName = name.trim();

    if (!trimmedName) {
      setValidationError('Please enter an item name.');
      return;
    }

    if (
      expirationDate.trim() &&
      !/^\d{4}-\d{2}-\d{2}$/.test(expirationDate.trim())
    ) {
      setValidationError('Enter the expiration date as YYYY-MM-DD.');
      return;
    }

    const parsedQuantity = quantity.trim() ? Number(quantity) : null;
    const parsedGrams = grams.trim() ? Number(grams) : null;

    if (
      (parsedQuantity !== null && (!Number.isFinite(parsedQuantity) || parsedQuantity < 0)) ||
      (parsedGrams !== null && (!Number.isFinite(parsedGrams) || parsedGrams < 0))
    ) {
      setValidationError('Quantity and grams must be valid non-negative numbers.');
      return;
    }

    setValidationError('');

    try {
      await addItem.mutateAsync({
        name: trimmedName,
        quantity: parsedQuantity,
        unit: unit.trim() || null,
        category: category.trim() || null,
        grams: parsedGrams,
        expiration_date: expirationDate.trim() || null,
      });

      router.back();
    } catch {
      // The mutation error is displayed below.
    }
  }

  const inputStyle = {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    padding: spacing.md,
    color: colors.text,
  };

  return (
    <Screen title="Pantry Item">
      <Card>
        <View style={{ gap: spacing.md }}>
          <Text style={[typography.label, { color: colors.text }]}>
            Item name *
          </Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. Chicken breast"
            placeholderTextColor={colors.textMuted}
            style={inputStyle}
          />

          <Text style={[typography.label, { color: colors.text }]}>
            Quantity
          </Text>
          <TextInput
            value={quantity}
            onChangeText={setQuantity}
            placeholder="e.g. 2"
            keyboardType="decimal-pad"
            placeholderTextColor={colors.textMuted}
            style={inputStyle}
          />

          <Text style={[typography.label, { color: colors.text }]}>
            Unit
          </Text>
          <TextInput
            value={unit}
            onChangeText={setUnit}
            placeholder="e.g. pieces, cans, cups"
            placeholderTextColor={colors.textMuted}
            style={inputStyle}
          />

          <Text style={[typography.label, { color: colors.text }]}>
            Category
          </Text>
          <TextInput
            value={category}
            onChangeText={setCategory}
            placeholder="e.g. Meat, Dairy, Produce"
            placeholderTextColor={colors.textMuted}
            style={inputStyle}
          />

          <Text style={[typography.label, { color: colors.text }]}>
            Weight (grams)
          </Text>
          <TextInput
            value={grams}
            onChangeText={setGrams}
            placeholder="e.g. 500"
            keyboardType="decimal-pad"
            placeholderTextColor={colors.textMuted}
            style={inputStyle}
          />

          <Text style={[typography.label, { color: colors.text }]}>
            Expiration date
          </Text>
          <TextInput
            value={expirationDate}
            onChangeText={setExpirationDate}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={colors.textMuted}
            style={inputStyle}
          />

          {validationError ? (
            <Text style={{ color: colors.danger }}>{validationError}</Text>
          ) : null}

          {addItem.error ? (
            <Text style={{ color: colors.danger }}>
              Could not save item: {addItem.error.message}
            </Text>
          ) : null}

          <Button
            title={addItem.isPending ? 'Saving...' : 'Save item'}
            onPress={handleSave}
            disabled={addItem.isPending}
          />
          <Button
            title="Cancel"
            variant="secondary"
            onPress={() => router.back()}
            disabled={addItem.isPending}
          />
        </View>
      </Card>
    </Screen>
  );
}

