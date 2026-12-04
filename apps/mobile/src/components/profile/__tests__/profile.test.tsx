import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, type AlertButton } from 'react-native';

import { auth } from '@/api/auth';
import { BodyMetricsError, bodyMetricsService } from '@/api/bodyMetrics';
import { BODY_METRICS_STORAGE_KEY } from '@/api/bodyMetrics.mock';
import { ProfileError, profileService } from '@/api/profile';
import { PROFILE_GOAL_STORAGE_KEY } from '@/api/profile.mock';
import { mockSetup } from '@/api/setup.mock';
import ProfileScreen from '@/app/(tabs)/profile';
import { addDays, todayLocal } from '@/lib/dates';
import { createWrapper } from '@/test-utils/providers';
import type { BodyMetric } from '@/types/bodyMetrics';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
}));

function createTestWrapper() {
  const result = createWrapper();
  result.queryClient.setDefaultOptions({
    queries: { retry: false, gcTime: Infinity },
    mutations: { retry: false, gcTime: Infinity },
  });
  return result;
}

const row = (daysAgo: number, weightKg: number): BodyMetric => ({
  date: addDays(todayLocal(), -daysAgo),
  weightKg,
  waistCm: null,
});

async function seedWeighIns(rows: BodyMetric[]) {
  await AsyncStorage.setItem(BODY_METRICS_STORAGE_KEY, JSON.stringify(rows));
}

async function open() {
  const result = createTestWrapper();
  await render(<ProfileScreen />, { wrapper: result.wrapper });
  await waitFor(() => {
    expect(screen.queryByText('Loading weigh-ins…')).toBeNull();
    expect(screen.queryByText('Loading your profile…')).toBeNull();
  });
  return result;
}

const pill = (name: string) => screen.getByRole('radio', { name });

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.spyOn(mockSetup, 'get').mockResolvedValue({});
  jest.mocked(router.push).mockClear();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Profile: layout', () => {
  it('shows Weight, Progress, Goal and Units cards, then Sign out last', async () => {
    await open();
    expect(screen.getAllByRole('header').map((node) => node.props.children)).toEqual([
      'Profile',
      'Weight',
      'Progress',
      'Goal',
      'Units',
    ]);
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeOnTheScreen();
  });

  it('says the data is on this device only in mock mode', async () => {
    await open();
    expect(screen.getByText('Sample data')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Your goal, units and weigh-ins are saved on this device only, not to your account.',
      ),
    ).toBeOnTheScreen();
  });

  it('never shows premium or timezone', async () => {
    await open();
    expect(screen.queryByText(/premium/i)).toBeNull();
    expect(screen.queryByText(/timezone/i)).toBeNull();
  });
});

describe('Profile: Weight card', () => {
  it('shows "No weigh-ins yet" and Log weigh-in when there are none', async () => {
    await open();
    expect(screen.getByText('No weigh-ins yet')).toBeOnTheScreen();
    expect(screen.getByText('Log weigh-ins to see your trend.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Log weigh-in' }));
    expect(router.push).toHaveBeenCalledWith('/weigh-in');
  });

  it('shows the latest weigh-in in lb by default, with its date', async () => {
    await seedWeighIns([row(3, 80), row(0, 78.47)]);
    await open();
    expect(screen.getByTestId('latest-weight')).toHaveTextContent('173.0 lb');
    expect(screen.getByText('Today')).toBeOnTheScreen();
  });

  it('switching units to Metric changes the latest weight to kg', async () => {
    await seedWeighIns([row(1, 78.47)]);
    await open();
    expect(screen.getByTestId('latest-weight')).toHaveTextContent('173.0 lb');
    expect(screen.getByText('Yesterday')).toBeOnTheScreen();

    await fireEvent.press(pill('Metric'));

    await waitFor(() => expect(screen.getByTestId('latest-weight')).toHaveTextContent('78.5 kg'));
    expect(pill('Metric')).toBeChecked();
    expect(pill('Imperial')).not.toBeChecked();
  });

  it('shows a safe error with Try again when weigh-ins fail to load', async () => {
    jest
      .spyOn(bodyMetricsService, 'list')
      .mockRejectedValue(
        new BodyMetricsError('request_failed', 'Your weigh-ins could not be loaded.'),
      );
    await open();
    expect(screen.getAllByText('Your weigh-ins could not be loaded.').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Try again' }).length).toBeGreaterThan(0);
  });

  it('never shows raw error text', async () => {
    jest.spyOn(bodyMetricsService, 'list').mockRejectedValue(new Error('raw server text'));
    await open();
    expect(screen.queryByText('raw server text')).toBeNull();
    expect(screen.getByText('Your weigh-ins could not be loaded.')).toBeOnTheScreen();
  });
});

describe('Profile: Progress card', () => {
  it('shows this month’s change in the person’s units', async () => {
    await seedWeighIns([row(20, 80), row(10, 79), row(0, 78.47)]);
    await open();
    expect(screen.getByTestId('progress-line')).toHaveTextContent('-3.4 lb this month');
  });

  it('asks for another weigh-in when this month has only one', async () => {
    await seedWeighIns([row(45, 80), row(0, 79)]);
    await open();
    expect(screen.getByTestId('progress-line')).toHaveTextContent(
      'Log another weigh-in this month to see a change.',
    );
  });

  it('View progress opens /progress', async () => {
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'View progress' }));
    expect(router.push).toHaveBeenCalledWith('/progress');
  });
});

describe('Profile: Goal card', () => {
  it('selects the current goal (Maintain by default) and shows the targets note', async () => {
    await open();
    expect(pill('Maintain')).toBeChecked();
    expect(pill('Lose')).not.toBeChecked();
    expect(pill('Gain')).not.toBeChecked();
    expect(screen.getByText('Your daily targets update after this.')).toBeOnTheScreen();
  });

  it('saves on tap, shows Saved and invalidates ["ml"] so targets refetch', async () => {
    const { queryClient } = await open();
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');

    await fireEvent.press(pill('Lose'));

    await waitFor(() => expect(screen.getByText('Saved')).toBeOnTheScreen());
    expect(pill('Lose')).toBeChecked();
    expect(pill('Maintain')).not.toBeChecked();
    await expect(AsyncStorage.getItem(PROFILE_GOAL_STORAGE_KEY)).resolves.toBe('lose');
    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toContainEqual(['ml']);
  });

  it('tapping the goal already selected saves nothing', async () => {
    const update = jest.spyOn(profileService, 'update');
    await open();
    await fireEvent.press(pill('Maintain'));
    expect(update).not.toHaveBeenCalled();
  });

  it('shows a safe error as an alert when the save fails, and keeps the old goal', async () => {
    jest
      .spyOn(profileService, 'update')
      .mockRejectedValue(new ProfileError('request_failed', 'Your profile could not be saved.'));
    await open();

    await fireEvent.press(pill('Gain'));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Your profile could not be saved.');
    expect(screen.queryByText('Saved')).toBeNull();
    expect(pill('Maintain')).toBeChecked();
  });

  it('replaces raw error text with a fallback', async () => {
    jest.spyOn(profileService, 'update').mockRejectedValue(new Error('raw server text'));
    await open();
    await fireEvent.press(pill('Gain'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your goal could not be saved.');
  });

  it('shows an error with Try again when the profile cannot be loaded', async () => {
    jest
      .spyOn(profileService, 'get')
      .mockRejectedValue(new ProfileError('signed_out', 'Sign in to see your profile.'));
    await open();
    expect(screen.getAllByText('Sign in to see your profile.')).toHaveLength(2);
    expect(screen.queryByRole('radio')).toBeNull();
  });
});

describe('Profile: Units card', () => {
  it('selects Imperial by default and saves Metric on tap', async () => {
    await open();
    expect(pill('Imperial')).toBeChecked();
    await fireEvent.press(pill('Metric'));
    await waitFor(() => expect(pill('Metric')).toBeChecked());
    expect(screen.getByText('Saved')).toBeOnTheScreen();
  });

  it('pills are at least 44 pt tall', async () => {
    await open();
    for (const name of ['Lose', 'Maintain', 'Gain', 'Metric', 'Imperial']) {
      const style = [pill(name).props.style].flat();
      expect(style.some((s: { minHeight?: number } | undefined) => (s?.minHeight ?? 0) >= 44)).toBe(
        true,
      );
    }
  });
});

describe('Profile: sign out (Mason)', () => {
  it('asks to confirm with the same alert, then calls auth.signOut', async () => {
    const signOut = jest.spyOn(auth, 'signOut').mockResolvedValue();
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await open();

    await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));

    expect(alert).toHaveBeenCalledTimes(1);
    const [title, message, buttons] = alert.mock.calls[0]!;
    expect(title).toBe('Sign out?');
    expect(message).toBeUndefined();
    expect((buttons as AlertButton[]).map(({ text, style }) => ({ text, style }))).toEqual([
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive' },
    ]);
    expect(signOut).not.toHaveBeenCalled();

    await act(async () => {
      (buttons as AlertButton[])[1]!.onPress!();
    });
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
  });

  it('Cancel does not sign out', async () => {
    const signOut = jest.spyOn(auth, 'signOut').mockResolvedValue();
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
    const buttons = alert.mock.calls[0]![2] as AlertButton[];
    expect(buttons[0]!.onPress).toBeUndefined();
    expect(signOut).not.toHaveBeenCalled();
  });
});
