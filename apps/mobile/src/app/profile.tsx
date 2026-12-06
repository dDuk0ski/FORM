import { router } from 'expo-router';
import { Alert, Text } from 'react-native';

import { Button } from '@/components';
import {
  AppearanceCard,
  GoalCard,
  TargetsCard,
  ProfileDataSourceNotice,
  ProfileLayout,
  UnitsCard,
} from '@/components/profile';
import { useSignOut } from '@/hooks/useSession';
import { useTheme } from '@/theme';

// Profile, opened from the avatar on Today: targets, goal, units, appearance and sign out. Weight and progress live on Today
// (Quick log weigh-in and the Progress tile), so they are not repeated here.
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
    <ProfileLayout title="Profile" subtitle="Your targets and settings" onBack={() => router.back()}>
      <ProfileDataSourceNotice />
      <TargetsCard />
      <GoalCard />
      <UnitsCard />
      <AppearanceCard />
      <Button title="Sign out" variant="secondary" onPress={handleSignOut} disabled={signOut.isPending} />
      {signOut.isError ? (
        <Text accessibilityRole="alert" style={[typography.label, { color: colors.danger, textAlign: 'center' }]}>
          {signOut.error.message}
        </Text>
      ) : null}
    </ProfileLayout>
  );
}
