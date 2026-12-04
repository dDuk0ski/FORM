import { Alert, Text } from 'react-native';

import { Button } from '@/components';
import {
  GoalCard,
  ProfileDataSourceNotice,
  ProfileLayout,
  ProgressCard,
  UnitsCard,
  WeightCard,
} from '@/components/profile';
import { useSignOut } from '@/hooks/useSession';
import { useTheme } from '@/theme';

// Profile: account, body stats and goal, plus the weekly report.
// Goal and units are edited here (docs/PROFILE.md); the cards live in src/components/profile.
// TODO(Profile): edit profiles row (sex, birth_date, height_cm,
// activity_level). Starting targets come from the server.
// TODO(Profile): weekly insights — weight trend, strength trend, protein and
// calorie adherence, micronutrients averaging low.
// TODO(Profile): premium is a feature flag (profiles.is_premium) and a mock
// paywall screen, nothing more.
export default function ProfileScreen() {
  const { colors, typography } = useTheme();
  const signOut = useSignOut();

  // the root layout sends a signed out user back to welcome
  const handleSignOut = () => {
    Alert.alert('Sign out?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => signOut.mutate() },
    ]);
  };

  return (
    <ProfileLayout title="Profile" subtitle="Your weight, goal and units">
      <ProfileDataSourceNotice />
      <WeightCard />
      <ProgressCard />
      <GoalCard />
      <UnitsCard />
      <Button title="Sign out" variant="secondary" onPress={handleSignOut} disabled={signOut.isPending} />
      {signOut.isError ? (
        <Text accessibilityRole="alert" style={[typography.label, { color: colors.danger, textAlign: 'center' }]}>
          {signOut.error.message}
        </Text>
      ) : null}
    </ProfileLayout>
  );
}
