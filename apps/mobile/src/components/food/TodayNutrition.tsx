import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { env } from '@/api/env';
import { ErrorState, LoadingState } from '@/components';
import { useDailyNutrition, useRemoveLogEntry } from '@/hooks/useFoodLog';
import { useToday } from '@/hooks/useToday';
import { errorMessage } from '@/lib/errors';
import { todayLocal } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import { useTheme } from '@/theme';
import type { IsoDate } from '@/types/api';

import { DailyNutritionCard } from './DailyNutritionCard';
import { FoodLogList } from './FoodLogList';

export const SAMPLE_TARGETS_NOTE =
  'Targets are sample values until the nutrition service is connected.';
/** How long a removed entry can be brought back before it is actually removed. */
export const UNDO_MS = 5000;

export const ESTIMATE_TARGETS_NOTE =
  'Starting estimate from your profile. It adapts after 2-3 weeks of logging.';

/**
 * Today's totals and logged foods. Consumed amounts are ALWAYS the sum of the logged
 * entries. Daily targets come from GET /today (ml.getToday); if that is slow or fails, the
 * totals still show, just without progress bars.
 *
 * Drop this into the Today tab, or any screen that should show the day's nutrition.
 */
export function TodayNutrition({
  date,
  showHeadline = true,
}: {
  date?: IsoDate;
  /** Passed to the Nutrition card; off where the screen header shows "kcal left". */
  showHeadline?: boolean;
}) {
  const { colors, radii, spacing, typography } = useTheme();
  const day = date ?? todayLocal();
  const { entries, totals, isLoading, isError, error, refetch } = useDailyNutrition(day);
  const today = useToday();
  const remove = useRemoveLogEntry();

  // Remove waits a few seconds so it can be undone: the row hides at once, and the entry is only
  // removed when the timer runs out, another entry is removed, or the screen closes.
  const [pending, setPending] = useState<{ id: string; name: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef(pending);
  const mutateRef = useRef(remove.mutate);
  useEffect(() => {
    pendingRef.current = pending;
    mutateRef.current = remove.mutate;
  });
  const commit = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const current = pendingRef.current;
    if (current) mutateRef.current(current.id);
    pendingRef.current = null;
    setPending(null);
  };
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      const current = pendingRef.current;
      if (current) mutateRef.current(current.id);
    },
    [],
  );
  const startRemove = (entryId: string) => {
    commit();
    const entry = entries.find((e) => e.id === entryId);
    const next = { id: entryId, name: entry?.food_name ?? 'Entry' };
    pendingRef.current = next;
    setPending(next);
    haptics.tap();
    timer.current = setTimeout(commit, UNDO_MS);
  };
  const undo = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    pendingRef.current = null;
    setPending(null);
    haptics.select();
  };

  if (isLoading) {
    return <LoadingState label="Loading your log…" />;
  }
  if (isError) {
    return (
      <ErrorState
        title="Couldn't load your log"
        message={errorMessage(error, 'Try again in a moment.')}
        onRetry={() => void refetch()}
      />
    );
  }

  const targets = today.data?.targets ?? null;
  // Mock mode: the fixture's targets are sample values. Real mode: targets come from the
  // backend, so the only note is the estimate hint while they are still formula-based.
  const targetsNote = targets
    ? env.useMocks
      ? today.data?.stub
        ? SAMPLE_TARGETS_NOTE
        : null
      : today.data?.target_source === 'formula'
        ? ESTIMATE_TARGETS_NOTE
        : null
    : today.isError
      ? 'Targets are unavailable right now, so only totals are shown.'
      : null;

  return (
    <>
      <DailyNutritionCard
        totals={totals}
        targets={targets}
        targetsNote={targetsNote}
        showHeadline={showHeadline}
      />
      {pending ? (
        <View
          accessibilityLiveRegion="polite"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: spacing.md,
            paddingVertical: spacing.sm,
            paddingHorizontal: spacing.md,
            borderRadius: radii.pill,
            backgroundColor: colors.text,
          }}
        >
          <Text numberOfLines={1} style={[typography.label, { flex: 1, color: colors.background }]}>
            Removed {pending.name}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`Undo removing ${pending.name}`} hitSlop={8} onPress={undo}>
            <Text style={[typography.label, { color: colors.background, fontWeight: '700' }]}>Undo</Text>
          </Pressable>
        </View>
      ) : null}
      <FoodLogList
        entries={pending ? entries.filter((entry) => entry.id !== pending.id) : entries}
        onRemove={startRemove}
        removingId={remove.isPending ? (remove.variables ?? null) : null}
      />
      {remove.isError ? (
        <Text accessibilityRole="alert" style={[typography.body, { color: colors.danger }]}>
          {errorMessage(remove.error, 'Could not remove that entry.')} Your log was not changed.
        </Text>
      ) : null}
    </>
  );
}
