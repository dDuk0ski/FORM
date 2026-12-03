import { Text, View } from 'react-native';

import { Card } from '@/components';
import { useTheme } from '@/theme';

type CookSummaryCardProps = {
  title: string;
  text: string;
  chips?: string[];
};

export function CookSummaryCard({ title, text, chips = [] }: CookSummaryCardProps) {
  const { colors, spacing, radii, typography } = useTheme();

  return (
    <Card variant="soft">
      <Text style={[typography.label, { color: colors.link }]}>✦ {title}</Text>
      <Text style={[typography.body, { color: colors.text }]}>{text}</Text>
      {chips.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {chips.map((chip) => (
            <View
              key={chip}
              style={{
                backgroundColor: colors.primarySoft,
                borderRadius: radii.pill,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.xs,
              }}
            >
              <Text style={[typography.caption, { color: colors.onPrimarySoft }]}>{chip}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}
