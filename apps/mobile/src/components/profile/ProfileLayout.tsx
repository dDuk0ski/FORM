import type { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RoundBackButton } from '@/components/food';
import { useTheme } from '@/theme';

type ProfileLayoutProps = {
  title: string;
  subtitle?: string;
  /** Shows a round back button beside the title. */
  onBack?: () => void;
  children?: ReactNode;
};

/**
 * The Profile tab's layout, in the style of the food and Progress sheets: a tinted top
 * (headerProfile) with the title, and the content on a large rounded white sheet.
 */
export function ProfileLayout({ title, subtitle, onBack, children }: ProfileLayoutProps) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.headerProfile }}>
      {/* White under the sheet, so pulling past the end never shows the tint. */}
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: '50%',
          backgroundColor: colors.surface,
        }}
      />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
        <View
          style={{
            paddingTop: spacing.lg,
            paddingHorizontal: spacing.lg,
            paddingBottom: spacing.xl,
            gap: spacing.xs,
          }}
        >
          {onBack ? (
            <View style={{ marginBottom: spacing.sm }}>
              <RoundBackButton onPress={onBack} />
            </View>
          ) : null}
          <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={[typography.label, { color: colors.textMuted }]}>{subtitle}</Text>
          ) : null}
        </View>
        <View
          style={{
            flexGrow: 1,
            backgroundColor: colors.surface,
            borderTopLeftRadius: radii.sheet,
            borderTopRightRadius: radii.sheet,
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.xl,
            paddingBottom: spacing.xl,
            gap: spacing.lg,
          }}
        >
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
