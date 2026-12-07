import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components';
import { CookingBar } from '@/components/cook';
import {
  BriefCard,
  MacroPager,
  ProgressTile,
  ReadinessTile,
  WaterTile,
  TodayHeader,
  WeeklyReportLink,
  WhatToEatNext,
} from '@/components/today';
import { useCookingSession } from '@/hooks/useCookingSession';
import { useDailyNutrients } from '@/hooks/useDailyNutrients';
import { usePantry } from '@/hooks/usePantry';
import { useQuickRecipes } from '@/hooks/useQuickRecipes';
import { useToday } from '@/hooks/useToday';
import { formatDayHeading, todayLocal } from '@/lib/dates';
import { adjustmentTag } from '@/lib/targetExplanation';
import { briefChips, flagSentence } from '@/lib/today';
import { useTheme } from '@/theme';

// Today, after the "alt home" frame: the brief, quick log, calories and macros (with the eight
// micronutrients on the second page), weight and readiness, recipes that fit, and the gap
// closer. Targets and flags come from GET /today; nutrients from the food log. While a recipe is
// mid-cook, the "recipe mini viewer" bar floats over the bottom.
export default function TodayScreen() {
  const { colors, spacing, radii, typography } = useTheme();
  const today = todayLocal();
  const { data, isPending, error, refetch } = useToday();
  const nutrients = useDailyNutrients(today);
  const pantry = usePantry();
  const quick = useQuickRecipes();
  const cooking = useCookingSession();
  // The cooking bar slims down once the page is scrolled past the brief.
  const [scrolled, setScrolled] = useState(false);

  const items = useMemo(() => pantry.data ?? [], [pantry.data]);
  const flags = useMemo(() => data?.micronutrient_flags ?? [], [data]);
  const chips = useMemo(() => briefChips(items, flags, today), [items, flags, today]);
  const lines = data
    ? [data.rationale, data.protein_split.advice, flags[0] ? flagSentence(flags[0]) : '']
        .map((line) => line.trim())
        .filter(Boolean)
    : [];

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.headerHome }}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingBottom: cooking.data ? 88 : 0 }}
        scrollEventThrottle={32}
        onScroll={(event) => {
          const past = event.nativeEvent.contentOffset.y > 120;
          if (past !== scrolled) setScrolled(past);
        }}
      >
        <View
          style={{
            width: '90%',
            alignSelf: 'center',
            marginTop: spacing.md,
            marginBottom: spacing.lg,
            gap: spacing.lg,
          }}
        >
          <TodayHeader dateLabel={formatDayHeading()} />
          {data && lines.length ? <BriefCard lines={lines} chips={chips} /> : null}
        </View>

        <View
          style={{
            flexGrow: 1,
            backgroundColor: colors.surface,
            borderTopLeftRadius: radii.sheet,
            borderTopRightRadius: radii.sheet,
          }}
        >
          <View
            style={{
              width: '90%',
              alignSelf: 'center',
              paddingVertical: spacing.xl,
              gap: spacing.xl,
            }}
          >
            {isPending ? (
              <ActivityIndicator accessibilityLabel="Loading today" />
            ) : error ? (
              <View style={{ gap: spacing.md }}>
                <Text style={[typography.body, { color: colors.danger }]}>{error.message}</Text>
                <Button title="Retry" variant="secondary" onPress={() => void refetch()} />
              </View>
            ) : (
              <>
                <MacroPager
                  targets={data.targets}
                  consumed={data.consumed}
                  remaining={data.remaining}
                  nutrients={nutrients.data}
                  flags={flags}
                  tag={adjustmentTag(data.day_type, data.adjustment)}
                  onExplain={() => router.push('/why-targets')}
                />
                {/* the Figma's pair: weight trend and water, then readiness on its own row */}
                <View style={{ gap: spacing.md }}>
                  <View style={{ flexDirection: 'row', gap: spacing.md }}>
                    <ProgressTile />
                    <WaterTile />
                  </View>
                  <ReadinessTile />
                </View>
                <WeeklyReportLink />
                <WhatToEatNext picks={quick.picks} remaining={data.remaining} />
              </>
            )}
          </View>
        </View>
      </ScrollView>
      {cooking.data ? (
        <View
          style={{
            position: 'absolute',
            left: '5%',
            right: '5%',
            bottom: spacing.md,
          }}
        >
          <CookingBar floating compact={scrolled} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}
