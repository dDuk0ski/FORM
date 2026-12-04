import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { BodyMetricsError } from '@/api/bodyMetrics';
import { ProfileError } from '@/api/profile';
import { Card, ErrorState, LoadingState } from '@/components';
import { LogWeighInButton, ViewProgressButton, formatEntryDate } from '@/components/body';
import { softShadow } from '@/components/food';
import { useBodyMetrics, useUnits } from '@/hooks/useBodyMetrics';
import { useProfile, useUpdateProfile } from '@/hooks/useProfile';
import { todayLocal } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { latestWeighIn, pointsInRange, rangeFor } from '@/lib/progress';
import { formatWeight, formatWeightChange } from '@/lib/units';
import { useTheme } from '@/theme';
import type { Units } from '@/types/bodyMetrics';
import type { Goal } from '@/types/setup';

import { ChoicePills, type Choice } from './ChoicePills';

const GOAL_CHOICES: readonly Choice<Goal>[] = [
  { value: 'lose', label: 'Lose' },
  { value: 'maintain', label: 'Maintain' },
  { value: 'gain', label: 'Gain' },
];

const UNIT_CHOICES: readonly Choice<Units>[] = [
  { value: 'metric', label: 'Metric' },
  { value: 'imperial', label: 'Imperial' },
];

/** Only our own errors carry a message written for people; anything else gets `fallback`. */
function safeMessage(error: unknown, fallback: string): string {
  return errorMessage(
    error instanceof ProfileError || error instanceof BodyMetricsError ? error : null,
    fallback,
  );
}

function ProfileCard({ title, children }: { title: string; children: ReactNode }) {
  const { colors, typography } = useTheme();
  return (
    <Card variant="soft" style={softShadow(colors)}>
      <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
        {title}
      </Text>
      {children}
    </Card>
  );
}

/** The latest weigh-in in the person's units with its date, and Log weigh-in. */
export function WeightCard() {
  const { colors, spacing, typography } = useTheme();
  const metrics = useBodyMetrics();
  const units = useUnits();

  let body;
  if (metrics.isPending || units.isPending) {
    body = <LoadingState label="Loading weigh-ins…" />;
  } else if (units.isError || !units.data) {
    body = (
      <ErrorState
        message={safeMessage(units.error, 'Your units could not be loaded.')}
        onRetry={() => void units.refetch()}
      />
    );
  } else if (metrics.isError) {
    body = (
      <ErrorState
        message={safeMessage(metrics.error, 'Your weigh-ins could not be loaded.')}
        onRetry={() => void metrics.refetch()}
      />
    );
  } else {
    const latest = latestWeighIn(metrics.data);
    body = latest ? (
      <View style={{ gap: spacing.xs / 2 }}>
        <Text testID="latest-weight" style={[typography.number, { color: colors.text }]}>
          {formatWeight(latest.weightKg, units.data)}
        </Text>
        <Text style={[typography.label, { color: colors.textMuted }]}>
          {formatEntryDate(latest.date)}
        </Text>
      </View>
    ) : (
      <Text style={[typography.body, { color: colors.textMuted }]}>No weigh-ins yet</Text>
    );
  }

  return (
    <ProfileCard title="Weight">
      {body}
      <LogWeighInButton />
    </ProfileCard>
  );
}

/** One line about this month's weight change, and View progress. */
export function ProgressCard() {
  const { colors, typography } = useTheme();
  const metrics = useBodyMetrics();
  const units = useUnits();

  let line: string | null = null;
  if (metrics.isSuccess && units.isSuccess) {
    const points = pointsInRange(metrics.data, rangeFor('month', todayLocal()));
    if (metrics.data.length === 0) {
      line = 'Log weigh-ins to see your trend.';
    } else if (points.length < 2) {
      line = 'Log another weigh-in this month to see a change.';
    } else {
      const change = formatWeightChange(
        points[points.length - 1]!.weightKg,
        points[0]!.weightKg,
        units.data,
      );
      line = `${change} this month`;
    }
  }

  return (
    <ProfileCard title="Progress">
      {line ? (
        <Text testID="progress-line" style={[typography.body, { color: colors.text }]}>
          {line}
        </Text>
      ) : null}
      <ViewProgressButton />
    </ProfileCard>
  );
}

/** "Saved" after a successful save, and the error (as an alert) after a failed one. */
function SaveStatus({
  saved,
  error,
  fallback,
}: {
  saved: boolean;
  error: unknown;
  fallback: string;
}) {
  const { colors, typography } = useTheme();
  if (error) {
    return (
      <Text accessibilityRole="alert" style={[typography.label, { color: colors.danger }]}>
        {safeMessage(error, fallback)}
      </Text>
    );
  }
  if (saved) {
    return (
      <Text accessibilityLiveRegion="polite" style={[typography.label, { color: colors.success }]}>
        Saved
      </Text>
    );
  }
  return null;
}

/** Shared by the Goal and Units cards: loading and error states for the profile itself. */
function useProfileBody() {
  const profile = useProfile();
  if (profile.isPending) {
    return { profile: null, fallback: <LoadingState label="Loading your profile…" /> };
  }
  if (profile.isError) {
    return {
      profile: null,
      fallback: (
        <ErrorState
          message={safeMessage(profile.error, 'Your profile could not be loaded.')}
          onRetry={() => void profile.refetch()}
        />
      ),
    };
  }
  return { profile: profile.data, fallback: null };
}

/** Lose / Maintain / Gain. Saves on tap; the server recomputes the daily targets. */
export function GoalCard() {
  const { colors, typography } = useTheme();
  const { profile, fallback } = useProfileBody();
  const update = useUpdateProfile();
  // While saving, show the tapped pill as selected.
  const selected = update.isPending ? (update.variables.goal ?? null) : (profile?.goal ?? null);

  return (
    <ProfileCard title="Goal">
      {fallback ?? (
        <>
          <ChoicePills
            label="Goal"
            options={GOAL_CHOICES}
            selected={selected}
            disabled={update.isPending}
            onSelect={(goal) => {
              if (goal !== profile?.goal) {
                update.mutate({ goal });
              }
            }}
          />
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            Your daily targets update after this.
          </Text>
          <SaveStatus
            saved={update.isSuccess}
            error={update.error}
            fallback="Your goal could not be saved."
          />
        </>
      )}
    </ProfileCard>
  );
}

/** Metric / Imperial. Weigh in and Progress switch at once. */
export function UnitsCard() {
  const { profile, fallback } = useProfileBody();
  const update = useUpdateProfile();
  const selected = update.isPending ? (update.variables.units ?? null) : (profile?.units ?? null);

  return (
    <ProfileCard title="Units">
      {fallback ?? (
        <>
          <ChoicePills
            label="Units"
            options={UNIT_CHOICES}
            selected={selected}
            disabled={update.isPending}
            onSelect={(units) => {
              if (units !== profile?.units) {
                update.mutate({ units });
              }
            }}
          />
          <SaveStatus
            saved={update.isSuccess}
            error={update.error}
            fallback="Your units could not be saved."
          />
        </>
      )}
    </ProfileCard>
  );
}
