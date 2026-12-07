import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { scannerColors } from '@/components/scanner/scannerColors';
import { recognizeText } from '@/lib/textRecognition';
import { useTheme } from '@/theme';

type LabelScannerProps = {
  visible: boolean;
  onClose: () => void;
  /** The label's text (one row per line), or null when nothing could be read. */
  onRead: (text: string | null) => void;
};

/**
 * Full-screen camera for a nutrition facts label: frame the panel, take one photo, and the
 * phone reads its text with Apple Vision (no upload). The caller parses the text and shows
 * every value on the form for the person to confirm. Only shown when the build has the
 * text-recognition module (isTextRecognitionAvailable).
 */
export function LabelScanner({ visible, onClose, onRead }: LabelScannerProps) {
  const { spacing, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [reading, setReading] = useState(false);
  const [ready, setReady] = useState(false);

  const text = [typography.body, { color: scannerColors.onCamera, textAlign: 'center' as const }];

  const capture = async () => {
    if (!camera.current || reading) return;
    setReading(true);
    try {
      const photo = await camera.current.takePictureAsync({ quality: 0.8 });
      onRead(photo?.uri ? await recognizeText(photo.uri) : null);
    } catch {
      onRead(null);
    } finally {
      setReading(false);
    }
  };

  let body;
  if (!permission) {
    body = <ActivityIndicator color={scannerColors.onCamera} />;
  } else if (!permission.granted) {
    body = (
      <View style={{ gap: spacing.md, paddingHorizontal: spacing.xl }}>
        <Text style={text}>FORM needs the camera to read a nutrition label.</Text>
        {permission.canAskAgain ? (
          <Button title="Allow camera" variant="soft" onPress={() => void requestPermission()} />
        ) : (
          <Button
            title="Open Settings"
            variant="soft"
            onPress={() => void Linking.openSettings()}
          />
        )}
      </View>
    );
  } else {
    body = (
      <CameraView
        ref={camera}
        style={{ flex: 1, alignSelf: 'stretch' }}
        facing="back"
        onCameraReady={() => setReady(true)}
      />
    );
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: scannerColors.camera,
          paddingTop: insets.top + spacing.md,
          paddingBottom: Math.max(insets.bottom, spacing.lg),
          gap: spacing.md,
        }}
      >
        <Text accessibilityRole="header" style={[typography.heading, text]}>
          Scan a nutrition label
        </Text>
        <Text style={[typography.label, text, { paddingHorizontal: spacing.xl }]}>
          Fill the screen with the Nutrition Facts panel, flat and in good light.
        </Text>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>{body}</View>
        <View style={{ gap: spacing.sm, paddingHorizontal: spacing.xl }}>
          {reading ? (
            <View
              accessibilityLiveRegion="polite"
              style={{ alignItems: 'center', gap: spacing.sm }}
            >
              <ActivityIndicator color={scannerColors.onCamera} />
              <Text style={text}>Reading the label…</Text>
            </View>
          ) : (
            <Button
              title="Take photo"
              variant="soft"
              disabled={!permission?.granted || !ready}
              onPress={() => void capture()}
            />
          )}
          <Button title="Cancel" variant="softOutline" disabled={reading} onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}
