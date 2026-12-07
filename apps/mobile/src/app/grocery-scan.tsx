import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { Button } from '@/components';
import { NUMBER_PAD_DONE } from '@/components/NumberPadDone';
import { BarcodeScanner, scannerColors } from '@/components/scanner';
import { useBarcodeLookup } from '@/hooks/useBarcodeLookup';
import { useAddPantryItem } from '@/hooks/usePantry';
import { SHOPPING_LIST_KEY, useShoppingList, useUpdateShoppingList } from '@/hooks/useShoppingList';
import { addDays, formatShortDate, todayLocal } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { formatAmount, type PantryCategory } from '@/lib/pantry';
import type { ShoppingItem } from '@/lib/shoppingList';
import {
  addScan,
  matchShoppingItem,
  parsePantryGrams,
  removeRow,
  rowProblem,
  rowToPantryInput,
  setRowCategory,
  updateRow,
  type ScanRow,
} from '@/lib/pantryScan';
import { useTheme } from '@/theme';

// Grocery scan mode, from the Pantry tab: the camera stays open and every scan joins a
// running list (name, package size, amount, category and expiry, all editable). A scan that
// matches an unbought shopping list item ticks it. Done adds every row to the pantry and takes
// the ticked items off the shopping list (they are in the pantry now).

/** The camera sees a held package many times; the same code this soon after is not a second one. */
const REPEAT_SCAN_MS = 3000;

const CATEGORIES: { value: PantryCategory; label: string }[] = [
  { value: 'produce', label: 'Produce' },
  { value: 'protein', label: 'Meat' },
  { value: 'dairy', label: 'Dairy' },
  { value: 'bakery', label: 'Bakery' },
  { value: 'other', label: 'Staple' },
];

export default function GroceryScanScreen() {
  const { spacing, typography } = useTheme();
  const lookup = useBarcodeLookup();
  // loaded here so the list is in the cache by the first scan; read fresh from the cache then
  useShoppingList();
  const queryClient = useQueryClient();
  const updateShopping = useUpdateShoppingList();
  const addToPantry = useAddPantryItem();
  const [rows, setRows] = useState<ScanRow[]>([]);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [lastCode, setLastCode] = useState<string | null>(null);
  const lastScan = useRef<{ code: string; at: number } | null>(null);
  const today = todayLocal();

  const onScanned = (code: string) => {
    const last = lastScan.current;
    if (last && last.code === code && Date.now() - last.at < REPEAT_SCAN_MS) return;
    setLastCode(code);
    lookup.mutate(code, {
      onSuccess: (food) => {
        lastScan.current = { code, at: Date.now() };
        haptics.success();
        const isNew = !rows.some((row) => row.barcode === code);
        const match = food && isNew ? matchShoppingItem(queryClient.getQueryData<ShoppingItem[]>(SHOPPING_LIST_KEY) ?? [], food) : null;
        if (match) updateShopping.mutate({ type: 'check', id: match.id, checked: true });
        // from the latest rows, so an edit made while this lookup ran is kept
        setRows((current) => {
          const next = addScan(current, { barcode: code, food }, today);
          return match ? updateRow(next, code, { shopping_item_id: match.id }) : next;
        });
        // an unknown barcode opens straight away so the name can be typed
        if (!food && isNew) setOpenRow(code);
      },
    });
  };

  const untick = (ids: string[]) => {
    for (const id of ids) updateShopping.mutate({ type: 'check', id, checked: false });
  };

  const remove = (row: ScanRow) => {
    if (row.shopping_item_id) untick([row.shopping_item_id]);
    setRows((current) => removeRow(current, row.barcode));
  };

  const leave = () => {
    if (rows.length === 0) {
      router.back();
      return;
    }
    Alert.alert('Discard scanned items?', `${rows.length} scanned ${rows.length === 1 ? 'item is' : 'items are'} not in your pantry yet.`, [
      { text: 'Keep scanning', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          untick(rows.flatMap((row) => (row.shopping_item_id ? [row.shopping_item_id] : [])));
          router.back();
        },
      },
    ]);
  };

  const problems = rows.filter((row) => rowProblem(row) !== null).length;

  // Each row becomes a pantry item; only saved rows leave the list, so Done can be retried.
  const done = async () => {
    if (saving || problems > 0 || rows.length === 0) return;
    setSaving(true);
    const saved: ScanRow[] = [];
    for (const row of rows) {
      try {
        await addToPantry.mutateAsync(rowToPantryInput(row));
        saved.push(row);
      } catch {
        // stays on the list to try again
      }
    }
    setSaving(false);
    const ticked = saved.flatMap((row) => (row.shopping_item_id ? [row.shopping_item_id] : []));
    if (ticked.length) updateShopping.mutate({ type: 'removeMany', ids: ticked });
    if (saved.length === rows.length) {
      haptics.success();
      router.back();
      return;
    }
    setRows((current) => current.filter((row) => !saved.includes(row)));
    Alert.alert('Some items were not added', 'They are still on the list. Try Done again in a moment.');
  };

  const text = [typography.body, { color: scannerColors.onCamera }];

  let status = null;
  if (lookup.isPending) {
    status = (
      <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <ActivityIndicator color={scannerColors.onCamera} />
        <Text style={text}>Looking up {lastCode}…</Text>
      </View>
    );
  } else if (lookup.isError) {
    status = (
      <View accessibilityRole="alert" style={{ gap: spacing.xs }}>
        <Text style={text}>{errorMessage(lookup.error)}</Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Button title="Retry" variant="soft" onPress={() => lastCode && onScanned(lastCode)} />
          </View>
          <View style={{ flex: 1 }}>
            <Button title="Skip" variant="softOutline" onPress={() => lookup.reset()} />
          </View>
        </View>
      </View>
    );
  }

  return (
    <BarcodeScanner
      title="Scan groceries"
      caption={rows.length ? `${rows.length} scanned · keep going` : 'Scan each item as you unpack'}
      onScanned={onScanned}
      onBack={leave}
      active={!lookup.isPending && !saving}
    >
      {status}
      {rows.length > 0 ? (
        <ScrollView style={{ maxHeight: 260 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.sm }}>
          {rows.map((row) => (
            <ScanRowCard
              key={row.barcode}
              row={row}
              open={openRow === row.barcode}
              onToggle={() => setOpenRow(openRow === row.barcode ? null : row.barcode)}
              onChange={(patch) => setRows((current) => updateRow(current, row.barcode, patch))}
              onCategory={(category) => setRows((current) => setRowCategory(current, row.barcode, category, today))}
              onRemove={() => remove(row)}
            />
          ))}
        </ScrollView>
      ) : null}
      {rows.length > 0 ? (
        <Button
          title={
            saving
              ? 'Adding…'
              : problems > 0
                ? `Fix ${problems} ${problems === 1 ? 'item' : 'items'} to finish`
                : `Done, add ${rows.length} to pantry`
          }
          variant="soft"
          disabled={saving || problems > 0}
          onPress={() => void done()}
        />
      ) : null}
    </BarcodeScanner>
  );
}

function ScanRowCard({
  row,
  open,
  onToggle,
  onChange,
  onCategory,
  onRemove,
}: {
  row: ScanRow;
  open: boolean;
  onToggle: () => void;
  onChange: (patch: Partial<ScanRow>) => void;
  onCategory: (category: PantryCategory) => void;
  onRemove: () => void;
}) {
  const { spacing, radii, typography } = useTheme();
  const [gramsText, setGramsText] = useState(row.grams === null ? '' : String(row.grams));
  const [syncedGrams, setSyncedGrams] = useState(row.grams);
  // a repeat scan adds a package: show the new total
  if (row.grams !== syncedGrams) {
    setSyncedGrams(row.grams);
    setGramsText(row.grams === null ? '' : String(row.grams));
  }
  const problem = rowProblem(row);
  const unknown = row.food_id === null;
  const fieldText = { color: scannerColors.fieldText };
  const muted = [typography.caption, { color: scannerColors.fieldPlaceholder }];
  const field = {
    borderWidth: 1,
    borderColor: scannerColors.fieldBorder,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  };
  const expiry = row.expiration_date ? `Expires ${formatShortDate(row.expiration_date)}` : 'No expiry';
  const size = row.package_g ? formatAmount(row.package_g, 'g') : 'size unknown';

  return (
    <View style={{ backgroundColor: scannerColors.field, borderRadius: radii.md, padding: spacing.md, gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${row.name || 'Unknown product'}, ${expiry}. ${open ? 'Hide' : 'Edit'} details`}
          onPress={onToggle}
          style={{ flex: 1, gap: 2 }}
        >
          {unknown ? (
            <TextInput
              value={row.name}
              onChangeText={(name) => onChange({ name })}
              placeholder="Not found — enter it manually"
              placeholderTextColor={scannerColors.fieldPlaceholder}
              accessibilityLabel={`Name for barcode ${row.barcode}`}
              style={[typography.body, fieldText, field]}
            />
          ) : (
            <Text numberOfLines={1} style={[typography.body, fieldText, { fontWeight: '600' }]}>
              {row.name}
              {row.count > 1 ? ` ×${row.count}` : ''}
            </Text>
          )}
          <Text style={muted}>
            {unknown ? `Barcode ${row.barcode}` : size} · {expiry}
            {row.shopping_item_id ? ' · ticked off your list' : ''}
          </Text>
          {/* HOOK(manual food entry): when that screen lands, offer "Enter nutrition" here for
              unknown rows, open it with { barcode: row.barcode }, and on return set food_id and
              name from the food it saved. Until then the row is saved by name only. */}
        </Pressable>
        <TextInput
          value={gramsText}
          onChangeText={(value) => {
            setGramsText(value);
            const grams = value.trim() === '' ? null : (parsePantryGrams(value) ?? 0);
            setSyncedGrams(grams);
            onChange({ grams });
          }}
          placeholder="g"
          placeholderTextColor={scannerColors.fieldPlaceholder}
          keyboardType="decimal-pad"
          inputAccessoryViewID={NUMBER_PAD_DONE}
          accessibilityLabel={`Amount in grams for ${row.name || row.barcode}`}
          style={[typography.body, fieldText, field, { width: 72, textAlign: 'right' }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${row.name || row.barcode}`}
          onPress={onRemove}
          hitSlop={8}
        >
          <Text style={[typography.heading, { color: scannerColors.fieldPlaceholder }]}>×</Text>
        </Pressable>
      </View>

      {problem ? (
        <Text accessibilityRole="alert" style={[typography.caption, { color: scannerColors.fieldError }]}>
          {problem}
        </Text>
      ) : null}

      {open ? (
        <View style={{ gap: spacing.sm }}>
          <View accessibilityRole="radiogroup" accessibilityLabel="Category" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {CATEGORIES.map((option) => {
              const selected = row.category === option.value;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => onCategory(option.value)}
                  style={{
                    paddingHorizontal: spacing.sm,
                    paddingVertical: spacing.xs,
                    borderRadius: radii.pill,
                    borderWidth: 1,
                    borderColor: selected ? scannerColors.caption : scannerColors.fieldBorder,
                    backgroundColor: selected ? scannerColors.caption : 'transparent',
                  }}
                >
                  <Text style={[typography.caption, { color: selected ? scannerColors.onCaption : scannerColors.fieldText }]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Text style={[typography.caption, fieldText, { flex: 1 }]}>{expiry}</Text>
            <ExpiryButton
              label="−1 day"
              disabled={!row.expiration_date || row.expiration_date <= todayLocal()}
              onPress={() => row.expiration_date && onChange({ expiration_date: addDays(row.expiration_date, -1) })}
            />
            <ExpiryButton
              label="+1 day"
              onPress={() => onChange({ expiration_date: addDays(row.expiration_date ?? todayLocal(), 1) })}
            />
            <ExpiryButton label="No date" disabled={!row.expiration_date} onPress={() => onChange({ expiration_date: null })} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function ExpiryButton({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  const { spacing, radii, typography } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label === 'No date' ? 'No expiry date' : `Expiry ${label}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.xs,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: scannerColors.fieldBorder,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Text style={[typography.caption, { color: scannerColors.fieldText }]}>{label}</Text>
    </Pressable>
  );
}
