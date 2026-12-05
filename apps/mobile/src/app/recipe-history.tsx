import { router } from 'expo-router';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components';
import { RecipeLogRow } from '@/components/cook';
import { RoundBackButton } from '@/components/food';
import { useRecipeLogs } from '@/hooks/useRecipes';
import { useTheme } from '@/theme';

// Everything the user has cooked, newest first (recipe_logs).
export default function RecipeHistoryScreen() {
  const { colors, spacing, radii, typography } = useTheme();
  const logs = useRecipeLogs();

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.headerRecipes }}>
      <View
        style={{ width: '90%', alignSelf: 'center', gap: spacing.sm, marginBottom: spacing.lg }}
      >
        <RoundBackButton onPress={() => router.back()} />
        <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
          Cooking history
        </Text>
      </View>
      <View
        style={{
          flex: 1,
          backgroundColor: colors.surface,
          borderTopLeftRadius: radii.sheet,
          borderTopRightRadius: radii.sheet,
        }}
      >
        <ScrollView
          contentContainerStyle={{ width: '90%', alignSelf: 'center', paddingVertical: spacing.xl }}
        >
          {logs.isPending ? (
            <ActivityIndicator accessibilityLabel="Loading history" />
          ) : logs.error ? (
            <View style={{ gap: spacing.md }}>
              <Text style={[typography.body, { color: colors.danger }]}>{logs.error.message}</Text>
              <Button title="Retry" variant="secondary" onPress={() => void logs.refetch()} />
            </View>
          ) : logs.data.length === 0 ? (
            <Text style={[typography.body, { color: colors.textMuted }]}>
              Nothing cooked yet. Recipes you cook show up here.
            </Text>
          ) : (
            logs.data.map((log, index) => (
              <RecipeLogRow key={log.id} log={log} divider={index > 0} />
            ))
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}
