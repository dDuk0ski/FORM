import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';

import { useTheme } from '@/theme';

// The date and "Today", with the avatar that opens Profile (it is not a tab).
export function TodayHeader({ dateLabel }: { dateLabel: string }) {
  const { colors, typography } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
      <View>
        <Text style={[typography.label, { color: colors.textSecondary }]}>{dateLabel}</Text>
        <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
          Today
        </Text>
      </View>
      <Pressable
        onPress={() => router.push('/profile')}
        accessibilityRole="button"
        accessibilityLabel="Profile"
        hitSlop={6}
        style={({ pressed }) => ({
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: colors.surface,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <SymbolView name="person.fill" size={20} tintColor={colors.textSecondary} />
      </Pressable>
    </View>
  );
}
