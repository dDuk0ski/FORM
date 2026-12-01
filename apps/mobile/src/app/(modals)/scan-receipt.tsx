import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { env } from '@/api/env';
import { Button } from '@/components';
import { FoodSheetScreen, RoundBackButton, TabbedRow } from '@/components/food';
import { scannerColors } from '@/components/scanner';
import { useReceiptScan } from '@/hooks/useReceiptScan';
import { errorMessage } from '@/lib/errors';
import {
  receiptSummary,
  SAMPLE_RECEIPT_TEXT,
  type ReceiptCategory,
  type ReceiptItem,
} from '@/lib/receipt';
import { useTheme, type ColorTokens } from '@/theme';

// Scan a grocery receipt into the pantry. Open with router.push('/scan-receipt') from Pantry.
// Camera → "Reading receipt…" (Vision OCR + the on-device model, nothing leaves the phone) →
// "Review receipt" after Christian's frame: tick the items to keep, fix counts, then
// "Add N items to pantry". Mock mode and the simulator (no camera) offer a sample receipt.

const CATEGORY_TAB: Record<ReceiptCategory, keyof ColorTokens> = {
  produce: 'mealBreakfast',
  protein: 'foodTabRose',
  dairy: 'macroCarbs',
  bakery: 'foodTabKhaki',
  other: 'mealLunch',
};

export default function ScanReceiptModal() {
  const scan = useReceiptScan();
  const { state } = scan;

  if (state.phase === 'review') {
    return <ReviewReceipt scan={scan} />;
  }
  if (state.phase === 'reading') {
    return (
      <Status title="Reading receipt…" message="Text and items are read on your phone." busy />
    );
  }
  if (state.phase === 'error') {
    return (
      <Status
        title="Couldn't read that receipt"
        message={state.message}
        action={<Button title="Scan again" variant="soft" onPress={scan.reset} />}
      />
    );
  }
  return (
    <ReceiptCamera onPhoto={scan.readPhoto} onSample={() => scan.readText(SAMPLE_RECEIPT_TEXT)} />
  );
}

function Status({
  title,
  message,
  busy,
  action,
}: {
  title: string;
  message: string;
  busy?: boolean;
  action?: React.ReactNode;
}) {
  const { colors, spacing, typography } = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.md,
        padding: spacing.xl,
        backgroundColor: colors.headerAddFood,
      }}
    >
      {busy ? <ActivityIndicator /> : null}
      <Text style={[typography.heading, { color: colors.text, textAlign: 'center' }]}>{title}</Text>
      <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
        {message}
      </Text>
      {action}
      <Button title="Close" variant="softOutline" onPress={() => router.back()} />
    </View>
  );
}

function ReceiptCamera({
  onPhoto,
  onSample,
}: {
  onPhoto: (uri: string) => void;
  onSample: () => void;
}) {
  const { spacing, radii, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const camera = useRef<CameraView>(null);

  const capture = async () => {
    try {
      const photo = await camera.current?.takePictureAsync({ quality: 0.8 });
      if (photo?.uri) onPhoto(photo.uri);
    } catch {
      setFailed(true);
    }
  };

  const showCamera = permission?.granted && !failed;
  return (
    <View style={{ flex: 1, backgroundColor: scannerColors.camera }}>
      {showCamera ? (
        <CameraView
          ref={camera}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          facing="back"
          onCameraReady={() => setReady(true)}
          onMountError={() => setFailed(true)}
        />
      ) : null}
      <View
        style={{
          paddingTop: insets.top + spacing.sm,
          paddingHorizontal: spacing.lg,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <RoundBackButton
          onPress={() => router.back()}
          accessibilityLabel="Close"
          fill={scannerColors.backButton}
          iconColor={scannerColors.onBackButton}
        />
        <Text
          accessibilityRole="header"
          style={[
            typography.heading,
            { flex: 1, textAlign: 'center', color: scannerColors.onCamera },
          ]}
        >
          Scan receipt
        </Text>
        <View style={{ width: 44 }} />
      </View>

      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          padding: spacing.xl,
          gap: spacing.md,
        }}
      >
        {!permission ? null : !permission.granted && permission.canAskAgain ? (
          <Button title="Allow camera" variant="soft" onPress={requestPermission} />
        ) : !showCamera ? (
          <Text style={[typography.body, { color: scannerColors.onCamera, textAlign: 'center' }]}>
            The camera is not available here.
          </Text>
        ) : null}
      </View>

      <View
        style={{ alignItems: 'center', gap: spacing.md, paddingBottom: insets.bottom + spacing.xl }}
      >
        <View
          style={{
            backgroundColor: scannerColors.caption,
            borderRadius: radii.pill,
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.sm,
          }}
        >
          <Text style={[typography.label, { color: scannerColors.onCaption }]}>
            Fit the whole receipt in view, flat and in good light
          </Text>
        </View>
        {showCamera ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Take photo of receipt"
            accessibilityState={{ disabled: !ready }}
            disabled={!ready}
            onPress={capture}
            style={({ pressed }) => ({
              width: 76,
              height: 76,
              borderRadius: radii.pill,
              borderWidth: 5,
              borderColor: scannerColors.onCamera,
              opacity: !ready ? 0.4 : pressed ? 0.7 : 1,
            })}
          />
        ) : null}
        {env.useMocks || !showCamera ? (
          <Pressable accessibilityRole="button" onPress={onSample} hitSlop={spacing.sm}>
            <Text
              style={[
                typography.label,
                { color: scannerColors.onCamera, textDecorationLine: 'underline' },
              ]}
            >
              Try a sample receipt
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function ReviewReceipt({ scan }: { scan: ReturnType<typeof useReceiptScan> }) {
  const { colors, spacing, radii, typography } = useTheme();
  const [error, setError] = useState<string | null>(null);
  if (scan.state.phase !== 'review') return null;
  const { header, linesRead, items } = scan.state;
  const checked = items.filter((item) => item.checked);
  const addLabel = `Add ${checked.length} ${checked.length === 1 ? 'item' : 'items'} to pantry`;

  const add = () => {
    setError(null);
    scan.save.mutate(checked, {
      onSuccess: () => router.back(),
      onError: (e) => setError(errorMessage(e, 'Some items could not be added. Try again.')),
    });
  };

  return (
    <FoodSheetScreen
      title="Review receipt"
      tint="headerAddFood"
      onBack={() => router.back()}
      subtitle={null}
      top={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{
              width: 44,
              height: 52,
              borderRadius: radii.sm,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <SymbolView name="doc.text" tintColor={colors.textMuted} size={22} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[typography.heading, { color: colors.text }]} numberOfLines={1}>
              {header.store ?? 'Receipt'}
            </Text>
            <Text style={[typography.label, { color: colors.textMuted }]}>
              {receiptSummary(header, linesRead)}
            </Text>
          </View>
          <Pressable accessibilityRole="button" onPress={scan.reset} hitSlop={spacing.sm}>
            <Text
              style={[
                typography.label,
                { color: colors.text, textDecorationLine: 'underline', fontWeight: '600' },
              ]}
            >
              Rescan
            </Text>
          </Pressable>
        </View>
      }
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={[typography.label, { color: colors.text }]}>Scanned</Text>
        <Text style={[typography.label, { color: colors.textMuted }]}>
          {items.length} {items.length === 1 ? 'item' : 'items'}
        </Text>
      </View>
      <View style={{ gap: spacing.sm }}>
        {items.map((item) => (
          <ReceiptRow
            key={item.key}
            item={item}
            onToggle={() => scan.update(item.key, { checked: !item.checked })}
            onCount={(count) => scan.update(item.key, { count })}
          />
        ))}
      </View>
      {error ? <Text style={[typography.label, { color: colors.danger }]}>{error}</Text> : null}
      <Button
        title={scan.save.isPending ? 'Adding…' : addLabel}
        variant="soft"
        disabled={!checked.length || scan.save.isPending}
        onPress={add}
      />
    </FoodSheetScreen>
  );
}

function ReceiptRow({
  item,
  onToggle,
  onCount,
}: {
  item: ReceiptItem;
  onToggle: () => void;
  onCount: (count: number) => void;
}) {
  const { colors, spacing, typography } = useTheme();
  const tab = colors[CATEGORY_TAB[item.category]];
  const price = item.price === null ? '' : ` · ${item.price.toFixed(2)}`;
  return (
    <TabbedRow
      testID={`receipt-row-${item.key}`}
      tabColor={item.checked ? tab : colors.surfaceMuted}
      tab={
        <SymbolView
          name={item.checked ? 'checkmark.square.fill' : 'square'}
          tintColor={colors.stepper}
          size={22}
        />
      }
      accessory={<CountStepper value={item.count} onChange={onCount} name={item.name} />}
    >
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: item.checked }}
        accessibilityLabel={`${item.name}, ${item.count}`}
        onPress={onToggle}
        style={{ gap: spacing.xs / 2 }}
      >
        <Text
          style={[typography.body, { color: colors.text, fontWeight: '600' }]}
          numberOfLines={1}
        >
          {item.name}
        </Text>
        <Text
          style={[typography.caption, { color: colors.textMuted, fontFamily: 'Menlo' }]}
          numberOfLines={1}
        >
          Receipt: {item.raw}
          {price}
        </Text>
      </Pressable>
    </TabbedRow>
  );
}

function CountStepper({
  value,
  onChange,
  name,
}: {
  value: number;
  onChange: (v: number) => void;
  name: string;
}) {
  const { colors, radii, spacing, typography } = useTheme();
  const circle = (sign: -1 | 1) => {
    const disabled = sign < 0 && value <= 1;
    const filled = sign > 0;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${sign < 0 ? 'Fewer' : 'More'} ${name}`}
        accessibilityState={{ disabled }}
        disabled={disabled}
        hitSlop={spacing.xs}
        onPress={() => onChange(Math.max(1, value + sign))}
        style={{
          width: 28,
          height: 28,
          borderRadius: radii.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: filled ? colors.stepper : colors.surface,
          borderWidth: filled ? 0 : 1,
          borderColor: colors.chipBorder,
          opacity: disabled ? 0.4 : 1,
        }}
      >
        <SymbolView
          name={sign < 0 ? 'minus' : 'plus'}
          tintColor={filled ? colors.stepperText : colors.text}
          size={12}
          weight="bold"
        />
      </Pressable>
    );
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      {circle(-1)}
      <Text style={[typography.label, { color: colors.text, minWidth: 20, textAlign: 'center' }]}>
        {value}
      </Text>
      {circle(1)}
    </View>
  );
}
