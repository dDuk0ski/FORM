import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, type AlertButton } from 'react-native';

import { auth } from '@/api/auth';
import { ProfileError, profileService } from '@/api/profile';
import { PROFILE_GOAL_STORAGE_KEY } from '@/api/profile.mock';
import { mockSetup } from '@/api/setup.mock';
import ProfileScreen from '@/app/profile';
import { APPEARANCE_STORAGE_KEY } from '@/lib/appearance';
import { createWrapper } from '@/test-utils/providers';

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
  it('shows targets, then Goal, Units and Appearance, then Sign out last', async () => {
    await open();
    await screen.findByText('Calories');
    expect(screen.getAllByRole('header').map((node) => node.props.children)).toEqual([
      'Profile',
      'Daily targets',
      'Goal',
      'Units',
      'Appearance',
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
    // only Appearance (saved on the device) still offers choices
    expect(screen.queryByRole('radio', { name: 'Gain' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Metric' })).toBeNull();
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

describe('Profile: Appearance card', () => {
  it('starts on System and saves Dark on this device', async () => {
    await open();
    expect(await screen.findByRole('radio', { name: 'System', checked: true })).toBeOnTheScreen();
    await fireEvent.press(pill('Dark'));
    expect(screen.getByRole('radio', { name: 'Dark', checked: true })).toBeOnTheScreen();
    expect(await AsyncStorage.getItem(APPEARANCE_STORAGE_KEY)).toBe('dark');
  });
});

describe('Profile: Daily targets card', () => {
  it('shows the targets from GET /today and where they come from', async () => {
    await open();
    // mock mode with no setup: the sample day's targets, which are adaptive
    expect(await screen.findByText('2,680 kcal')).toBeOnTheScreen();
    expect(screen.getByText('175 g')).toBeOnTheScreen();
    expect(screen.getByText(/Adapting to your log/)).toBeOnTheScreen();
  });
});
