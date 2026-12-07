import { ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useToday } from '@/hooks/useToday';
import { enterUp } from '@/lib/motion';
import { formatGrams } from '@/lib/nutrition';
import { breakdownRows, inputFacts, methodNote } from '@/lib/targetExplanation';
import { useTheme } from '@/theme';

// "Why this number?": the calorie target as a short sum, what the estimate rests on, and a line
// on protein and fat. Reads GET /today from the cache Today already filled.
export default function WhyTargetsSheet() {
  const { colors, spacing, radii, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const { data } = useToday();

  if (!data) {
    return (
      <View style={{ padding: spacing.xl }}>
        <Text style={[typography.body, { color: colors.textMuted }]}>Loading today…</Text>
      </View>
    );
  }

  const rows = breakdownRows(data);
  const facts = inputFacts(data);

  return (
    <ScrollView
      contentContainerStyle={{
        width: '90%',
        alignSelf: 'center',
        paddingTop: spacing.xl,
        paddingBottom: Math.max(insets.bottom, spacing.lg),
        gap: spacing.lg,
      }}
    >
      <Text accessibilityRole="header" style={[typography.sectionTitle, { color: colors.text }]}>
        Why this number?
      </Text>

      {rows.length ? (
        <Animated.View
          entering={enterUp()}
          style={{
            borderRadius: radii.xlSoft,
            borderWidth: 1,
            borderColor: colors.cardBorder,
            paddingHorizontal: spacing.md,
          }}
        >
          {rows.map((row, index) => (
            <View
              key={row.key}
              accessible
              accessibilityLabel={`${row.label}, ${row.op === '−' ? 'minus ' : ''}${row.value} calories${row.detail ? `. ${row.detail}` : ''}`}
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: spacing.sm,
                paddingVertical: spacing.sm,
                borderTopWidth: index > 0 && row.total ? 1 : 0,
                borderTopColor: colors.cardBorder,
              }}
            >
              <Text
                style={[
                  typography.label,
                  { width: 14, textAlign: 'center', color: colors.textMuted },
                ]}
              >
                {row.op}
              </Text>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[row.total ? typography.subhead : typography.label, { color: colors.text }]}>
                  {row.label}
                </Text>
                {row.detail ? (
                  <Text style={[typography.caption, { color: colors.textMuted }]}>{row.detail}</Text>
                ) : null}
              </View>
              <Text
                style={[
                  row.key === 'target' ? typography.metric : typography.label,
                  { color: colors.text, fontVariant: ['tabular-nums'] },
                ]}
              >
                {row.value}
                <Text style={[typography.caption, { color: colors.textMuted }]}> kcal</Text>
              </Text>
            </View>
          ))}
        </Animated.View>
      ) : (
        <Text style={[typography.body, { color: colors.textMuted }]}>
          {data.rationale || 'The breakdown shows once your targets are calculated.'}
        </Text>
      )}

      <Animated.View entering={enterUp(60)} style={{ gap: spacing.sm }}>
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>Based on</Text>
        {facts.map((fact) => (
          <View
            key={fact.key}
            accessible
            accessibilityLabel={`${fact.label}: ${fact.value}`}
            style={{ flexDirection: 'row', justifyContent: 'space-between' }}
          >
            <Text style={[typography.label, { color: colors.text }]}>{fact.label}</Text>
            <Text style={[typography.label, { color: colors.text, fontVariant: ['tabular-nums'] }]}>
              {fact.value}
            </Text>
          </View>
        ))}
        <Text style={[typography.caption, { color: colors.textMuted }]}>{methodNote(data)}</Text>
      </Animated.View>

      <Animated.View entering={enterUp(120)} style={{ gap: spacing.xs }}>
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>Macros</Text>
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          Protein {formatGrams(data.targets.protein_g)} g and fat {formatGrams(data.targets.fat_g)} g
          stay the same every day. Training and rest days only move carbs, {formatGrams(data.targets.carb_g)} g
          today.
        </Text>
      </Animated.View>
    </ScrollView>
  );
}
