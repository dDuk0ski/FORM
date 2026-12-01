import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { pantry } from '@/api/pantry';

// No camera under Jest, and no on-device model: the sample receipt runs the code-only path.
jest.mock('expo-camera', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  function CameraView() {
    return React.createElement(View, { testID: 'camera-view' });
  }
  return {
    CameraView,
    useCameraPermissions: () => [
      { granted: true, status: 'granted', canAskAgain: true },
      jest.fn(),
      jest.fn(),
    ],
  };
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('opens from Pantry, reviews the sample receipt and adds the ticked items', async () => {
  const add = jest.spyOn(pantry, 'add');
  await renderRouter('src/app', { initialUrl: '/pantry' });

  await fireEvent.press(await screen.findByRole('button', { name: 'Scan receipt' }));
  expect(await screen.findByRole('header', { name: 'Scan receipt' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Take photo of receipt' })).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Try a sample receipt' }));
  expect(await screen.findByRole('header', { name: 'Review receipt' })).toBeOnTheScreen();
  expect(screen.getByText('Wholefoods Market')).toBeOnTheScreen();
  expect(screen.getByText('Oct 31 · $45.93 · 7 lines read')).toBeOnTheScreen();
  expect(screen.getByText('6 items')).toBeOnTheScreen();
  // Paper towels are on the receipt but are not food.
  expect(screen.queryByText(/Paper/)).toBeNull();

  // Untick one and bump the bananas.
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Baby Spinach, 1' }));
  await fireEvent.press(screen.getByRole('button', { name: 'More Bananas' }));

  await fireEvent.press(screen.getByRole('button', { name: 'Add 5 items to pantry' }));
  await waitFor(() => expect(add).toHaveBeenCalledTimes(5));
  expect(add).toHaveBeenCalledWith(
    expect.objectContaining({
      name: 'Bananas',
      quantity: 7,
      unit: 'pcs',
      category: 'produce',
      expiration_date: '2026-11-05',
    }),
  );
  expect(add).not.toHaveBeenCalledWith(expect.objectContaining({ name: 'Baby Spinach' }));
});
