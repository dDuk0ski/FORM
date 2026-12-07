import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { NumberPadDone } from '@/components/NumberPadDone';
import { useOnboardingStatus } from '@/hooks/useOnboarding';
import { useRestTimerRoot } from '@/hooks/useRestTimer';
import { useSession } from '@/hooks/useSession';
import { restoreAppearance } from '@/lib/appearance';
import { radii, useTheme } from '@/theme';

function RootNavigator() {
  const { colors, scheme } = useTheme();
  const { data: session, isPending: sessionPending } = useSession();
  const { data: isOnboarded, isPending: onboardingPending } = useOnboardingStatus(session?.user.id);
  const isSignedIn = session != null;

  // wait for both lookups, otherwise a returning user could see the wrong group for a frame
  // (onboarding only loads once someone is signed in)
  if (sessionPending || (isSignedIn && onboardingPending)) return null;

  const isOnboardedFlag = isOnboarded === true;
  const needsSetup = isSignedIn && !isOnboardedFlag;
  const isReady = isSignedIn && isOnboardedFlag;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        // the status bar belongs to the screens here, so it follows the scheme chosen in Profile
        statusBarStyle: scheme === 'dark' ? 'light' : 'dark',
      }}
    >
      <Stack.Protected guard={isReady}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="(modals)" options={{ presentation: 'modal' }} />
        <Stack.Screen
          name="pantry-item"
          options={{
            presentation: 'formSheet',
            sheetAllowedDetents: 'fitToContents',
            sheetGrabberVisible: true,
            sheetCornerRadius: radii.sheet,
            contentStyle: { backgroundColor: colors.surface },
          }}
        />
        <Stack.Screen
          name="readiness-checkin"
          options={{
            presentation: 'formSheet',
            sheetAllowedDetents: 'fitToContents',
            sheetGrabberVisible: true,
            sheetCornerRadius: radii.sheet,
            contentStyle: { backgroundColor: colors.surface },
          }}
        />
        <Stack.Screen
          name="shopping-list"
          options={{
            presentation: 'formSheet',
            sheetAllowedDetents: [0.6, 1],
            sheetGrabberVisible: true,
            sheetCornerRadius: radii.sheet,
            contentStyle: { backgroundColor: colors.surface },
          }}
        />
        <Stack.Screen name="pantry-scan" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="grocery-scan" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="profile" />
        <Stack.Screen name="choose-exercise" />
        <Stack.Screen name="routine-builder" />
        <Stack.Screen name="recommend-workout" />
        <Stack.Screen name="log-sets" />
        <Stack.Screen name="fitness-setup" options={{ gestureEnabled: false }} />
        <Stack.Screen name="recipe/[id]" />
        <Stack.Screen
          name="quick-recipe"
          options={{
            presentation: 'formSheet',
            sheetAllowedDetents: [0.8, 1],
            sheetGrabberVisible: true,
            sheetCornerRadius: radii.sheet,
            contentStyle: { backgroundColor: colors.surface },
          }}
        />
        <Stack.Screen
          name="why-targets"
          options={{
            presentation: 'formSheet',
            sheetAllowedDetents: 'fitToContents',
            sheetGrabberVisible: true,
            sheetCornerRadius: radii.sheet,
            contentStyle: { backgroundColor: colors.surface },
          }}
        />
        <Stack.Screen name="weekly-report" />
        <Stack.Screen name="cooking/[id]" options={{ presentation: 'fullScreenModal' }} />
      </Stack.Protected>
      <Stack.Protected guard={needsSetup}>
        <Stack.Screen name="(setup)" />
      </Stack.Protected>
      <Stack.Protected guard={!isSignedIn}>
        <Stack.Screen name="(onboarding)" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient());
  const { scheme } = useTheme();
  // the rest timer lives here, above every screen: it keeps running (and buzzes when it's up)
  // while the logger is closed, which the workout bar on the tabs shows
  useRestTimerRoot();
  // a saved Light or Dark choice from Profile wins over the phone's setting
  useEffect(() => {
    void restoreAppearance();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        {/* follows the app's scheme, which Profile can set apart from the phone's */}
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <RootNavigator />
        <NumberPadDone />
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
