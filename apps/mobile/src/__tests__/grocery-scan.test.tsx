import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AccessibilityInfo } from 'react-native';

import { SAMPLE_UNKNOWN_BARCODE } from '@/api/barcode.mock';
import { pantry } from '@/api/pantry';
import GroceryScanScreen from '@/app/grocery-scan';
import { addDays, todayLocal } from '@/lib/dates';
import type { ShoppingItem } from '@/lib/shoppingList';
import { createWrapper } from '@/test-utils/providers';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
}));

jest.mock('expo-camera', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  function CameraView() {
    return React.createElement(View, { testID: 'camera-view' });
  }
  CameraView.isAvailableAsync = () => Promise.reject(new Error('web only'));
  return {
    CameraView,
    useCameraPermissions: () => [{ granted: true, status: 'granted', canAskAgain: true }, jest.fn(), jest.fn()],
  };
});

// sample codes from src/api/barcode.mock.ts
const BANANA = '2000000000015'; // 900 g package
const YOGURT = '200000000042'; // 500 g package
const LIST_KEY = 'form.shopping-list.v1';

async function setup() {
  const { wrapper, queryClient } = createWrapper();
  queryClient.setDefaultOptions({
    queries: { retry: false, gcTime: Infinity },
    mutations: { retry: false, gcTime: Infinity },
  });
  await render(<GroceryScanScreen />, { wrapper });
}

async function scan(code: string) {
  await fireEvent.changeText(screen.getByLabelText('Barcode number'), code);
  await fireEvent.press(screen.getByRole('button', { name: 'Look up barcode' }));
  await waitFor(() => expect(screen.queryByText(`Looking up ${code}…`)).toBeNull());
}

async function savedList(): Promise<ShoppingItem[]> {
  return JSON.parse((await AsyncStorage.getItem(LIST_KEY)) ?? '[]') as ShoppingItem[];
}

async function pantryRows(foodId: string | null, name?: string) {
  return (await pantry.list()).filter((item) => item.food_id === foodId && (name === undefined || item.name === name));
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Grocery scan mode', () => {
  it('keeps scanning into a list and adds every row on Done', async () => {
    const before = (await pantryRows('f_2041')).length;
    await setup();
    await scan(BANANA);
    await scan(YOGURT);
    expect(screen.getByText('Banana, raw')).toBeOnTheScreen();
    expect(screen.getByLabelText('Amount in grams for Banana, raw').props.value).toBe('900');
    expect(screen.getByText(/900g · Expires/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Done, add 2 to pantry' }));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    const yogurt = await pantryRows('f_2041');
    expect(yogurt).toHaveLength(before + 1);
    expect(yogurt[0]).toMatchObject({ grams: 500, unit: 'g', category: 'dairy', expiration_date: addDays(todayLocal(), 7) });
  });

  it('counts a second scan of the same product as another package', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    await setup();
    await scan(BANANA);
    now.mockReturnValue(1_000_000 + 1000);
    await scan(BANANA); // the camera still seeing the same pack: ignored
    expect(screen.getByLabelText('Amount in grams for Banana, raw').props.value).toBe('900');
    now.mockReturnValue(1_000_000 + 10_000);
    await scan(BANANA);
    expect(screen.getByText('Banana, raw ×2')).toBeOnTheScreen();
    expect(screen.getByLabelText('Amount in grams for Banana, raw').props.value).toBe('1800');
  });

  it('ticks a matching shopping list item and takes it off the list on Done', async () => {
    const item: ShoppingItem = {
      id: 's1', name: 'Bananas', food_id: 'f_0455', grams: 500, recipe_name: null, checked: false, added_at: '2026-12-01T00:00:00Z',
    };
    const other = { ...item, id: 's2', name: 'Rice', food_id: 'f-rice' };
    await AsyncStorage.setItem(LIST_KEY, JSON.stringify([item, other]));
    await setup();
    await scan(BANANA);
    await waitFor(async () => expect((await savedList()).find((i) => i.id === 's1')?.checked).toBe(true));
    expect(screen.getByText(/ticked off your list/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Done, add 1 to pantry' }));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    await waitFor(async () => expect((await savedList()).map((i) => i.id)).toEqual(['s2']));
  });

  it('unticks the shopping list item when its row is removed', async () => {
    const item: ShoppingItem = {
      id: 's1', name: 'Banana, raw', food_id: null, grams: null, recipe_name: null, checked: false, added_at: '2026-12-01T00:00:00Z',
    };
    await AsyncStorage.setItem(LIST_KEY, JSON.stringify([item]));
    await setup();
    await scan(BANANA);
    await waitFor(async () => expect((await savedList())[0]?.checked).toBe(true));
    await fireEvent.press(screen.getByRole('button', { name: 'Remove Banana, raw' }));
    await waitFor(async () => expect((await savedList())[0]?.checked).toBe(false));
    expect(screen.queryByRole('button', { name: /Done/ })).toBeNull();
  });

  it('keeps an unknown barcode as a row to name by hand', async () => {
    await setup();
    await scan(SAMPLE_UNKNOWN_BARCODE);
    const name = screen.getByLabelText(`Name for barcode ${SAMPLE_UNKNOWN_BARCODE}`);
    expect(name.props.placeholder).toBe('Not found — enter it manually');
    expect(screen.getByText(`Barcode ${SAMPLE_UNKNOWN_BARCODE} · No expiry`)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Fix 1 item to finish' })).toBeDisabled();

    await fireEvent.changeText(name, 'Farm honey');
    await fireEvent.press(screen.getByRole('button', { name: 'Done, add 1 to pantry' }));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect((await pantryRows(null, 'Farm honey'))[0]).toMatchObject({ quantity: 1, unit: 'pcs', grams: null });
  });

  it('edits category and expiry on a row', async () => {
    await setup();
    await scan(YOGURT);
    await fireEvent.press(screen.getByRole('button', { name: /Greek yogurt.*Edit details/ }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Staple' }));
    expect(screen.getAllByText(/No expiry/).length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByRole('button', { name: 'Expiry +1 day' }));
    expect(screen.getAllByText(/Expires/).length).toBeGreaterThan(0);
    await fireEvent.changeText(screen.getByLabelText(/Amount in grams for Greek yogurt/), '250');
    await fireEvent.press(screen.getByRole('button', { name: 'Done, add 1 to pantry' }));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    const rows = await pantryRows('f_2041');
    expect(rows[0]).toMatchObject({ grams: 250, category: 'other', expiration_date: addDays(todayLocal(), 1) });
  });
});
