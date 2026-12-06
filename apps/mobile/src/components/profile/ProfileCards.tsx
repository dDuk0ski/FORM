import type { ReactNode } from 'react';
import { Text } from 'react-native';

import { BodyMetricsError } from '@/api/bodyMetrics';
import { ProfileError } from '@/api/profile';
import { Card, ErrorState, LoadingState } from '@/components';
import { softShadow } from '@/components/food';
import { useProfile, useUpdateProfile } from '@/hooks/useProfile';
import { useAppearance, type AppearanceChoice } from '@/lib/appearance';
import { errorMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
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

const APPEARANCE_CHOICES: readonly Choice<AppearanceChoice>[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** Light or dark mode, or follow the phone's setting. */
export function AppearanceCard() {
  const [choice, setChoice] = useAppearance();
  return (
    <ProfileCard title="Appearance">
      <ChoicePills
        label="Appearance"
        options={APPEARANCE_CHOICES}
        selected={choice}
        onSelect={(next) => {
          if (next !== choice) {
            haptics.select();
            setChoice(next);
          }
        }}
      />
    </ProfileCard>
  );
}
