import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';

import { foodService } from '@/api/foods';
import { pantry } from '@/api/pantry';
import FoodDetailModal from '@/app/(modals)/food-detail';
import { addDays, localDateOf, nowUtcIso, todayLocal } from '@/lib/dates';
import { createWrapper } from '@/test-utils/providers';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: jest.fn(),
}));

// Sample barcode foods (src/api/barcode.mock.ts): banana 900 g package, yogurt 500 g with a
// 170 g serving, whey with no package size. The test opens food detail the way the scanner
// does, with the package size in the params.
async function openScanned(params: Record<string, string>) {
  jest.mocked(useLocalSearchParams).mockReturnValue({ source: 'barcode', ...params } as never);
  const { wrapper, queryClient } = createWrapper();
  queryClient.setDefaultOptions({
    queries: { retry: false, gcTime: Infinity },
    mutations: { retry: false, gcTime: Infinity },
  });
  await render(<FoodDetailModal />, { wrapper });
}

async function pantryRow(foodId: string) {
  return (await pantry.list()).find((item) => item.food_id === foodId);
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

describe('Scanned food: log, pantry, or both', () => {
  it('offers the three choices and logs a portion by default', async () => {
    await openScanned({ id: 'f_0455', packageG: '900' });
    expect(await screen.findByRole('radio', { name: 'Log a portion' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Add to pantry' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Log 1 serving, put the rest away' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Add to log' })).toBeOnTheScreen();
  });

  it('adds the whole package to the pantry with a default expiry', async () => {
    await openScanned({ id: 'f_0455', packageG: '900' });
    await fireEvent.press(await screen.findByRole('radio', { name: 'Add to pantry' }));
    expect(screen.getByLabelText('Amount (g)').props.value).toBe('900');
    await fireEvent.press(screen.getByRole('button', { name: 'Add to pantry' }));
    expect(await screen.findByText('Added to your pantry')).toBeOnTheScreen();
    expect(await pantryRow('f_0455')).toMatchObject({
      grams: 900,
      unit: 'g',
      category: 'produce',
      expiration_date: addDays(todayLocal(), 5),
    });
  });

  it('logs one serving and puts the rest of the package away', async () => {
    await openScanned({ id: 'f_2041', packageG: '500' });
    await fireEvent.press(await screen.findByRole('radio', { name: 'Log 1 serving, put the rest away' }));
    expect(screen.getByLabelText('Left in the package (g)').props.value).toBe('330');
    await fireEvent.press(screen.getByRole('button', { name: 'Log and put the rest away' }));
    expect(await screen.findByText('Logged and put away')).toBeOnTheScreen();

    const entries = await foodService.listLogEntries(localDateOf(nowUtcIso()));
    expect(entries.find((entry) => entry.food_id === 'f_2041')).toMatchObject({ grams: 170, source: 'barcode' });
    expect(await pantryRow('f_2041')).toMatchObject({ grams: 330, category: 'dairy' });
  });

  it('asks how much is left when the package size is unknown', async () => {
    await openScanned({ id: 'f_7712' });
    await fireEvent.press(await screen.findByRole('radio', { name: 'Log 1 serving, put the rest away' }));
    const field = screen.getByLabelText('How much is left? (g)');
    expect(field.props.value).toBe('');
    expect(screen.getByRole('button', { name: 'Log and put the rest away' })).toBeDisabled();
    await fireEvent.changeText(field, '870');
    await fireEvent.press(screen.getByRole('button', { name: 'Log and put the rest away' }));
    expect(await screen.findByText('Logged and put away')).toBeOnTheScreen();
    expect(await pantryRow('f_7712')).toMatchObject({ grams: 870, expiration_date: null });
  });

  it('hides the pantry choices when the food is already in the pantry', async () => {
    await pantry.add({
      name: 'Apple',
      quantity: 400,
      unit: 'g',
      grams: 400,
      food_id: 'f_9001',
      category: 'produce',
      expiration_date: null,
    });
    await openScanned({ id: 'f_9001' });
    expect(await screen.findByText('It’s in your pantry, so logging takes it from there.')).toBeOnTheScreen();
    expect(screen.queryByRole('radio', { name: 'Add to pantry' })).toBeNull();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add to log' })).toBeOnTheScreen());
  });
});
