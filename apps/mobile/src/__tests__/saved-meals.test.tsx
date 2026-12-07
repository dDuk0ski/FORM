import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert } from 'react-native';

import { foodService } from '@/api/foods';
import { savedMealService } from '@/api/savedMeals';
import SavedMealModal from '@/app/(modals)/saved-meal';
import { SavedMealsSection } from '@/components/food';
import { todayLocal } from '@/lib/dates';
import { createWrapper } from '@/test-utils/providers';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: jest.fn(),
}));

const params = useLocalSearchParams as jest.Mock;

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  params.mockReturnValue({});
});

async function saveBreakfast() {
  await savedMealService.save({
    id: 'sm1',
    name: 'Usual breakfast',
    meal: 'breakfast',
    items: [
      { food_id: 'f_0931', grams: 80 },
      { food_id: 'f_7712', grams: 30 },
    ],
  });
}

describe('Saved meals on Log food', () => {
  it('logs a saved meal in one tap: one entry per food, at its meal', async () => {
    await saveBreakfast();
    const { wrapper } = createWrapper();
    await render(<SavedMealsSection loggedMeals={[]} />, { wrapper });

    expect(await screen.findByText('Usual breakfast')).toBeOnTheScreen();
    expect(screen.getByText('423 kcal · Oats, Whey protein powder')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Log Usual breakfast' }));

    expect(await screen.findByText('Logged “Usual breakfast” to Breakfast.')).toBeOnTheScreen();
    const entries = await foodService.listLogEntries(todayLocal());
    expect(entries.map((e) => [e.food_id, e.grams, e.meal, e.source])).toEqual([
      ['f_0931', 80, 'breakfast', 'manual'],
      ['f_7712', 30, 'breakfast', 'manual'],
    ]);
  });

  it('offers to save each meal logged today, and to build a new one', async () => {
    const { wrapper } = createWrapper();
    await render(<SavedMealsSection loggedMeals={['breakfast', 'snack']} />, { wrapper });
    expect(
      await screen.findByText('Save a meal you eat often, then log it in one tap.'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Save breakfast as a meal' }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/saved-meal',
      params: { fromMeal: 'breakfast' },
    });
    expect(screen.getByRole('button', { name: 'Save snacks as a meal' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'New saved meal' }));
    expect(router.push).toHaveBeenCalledWith('/saved-meal');
  });

  it('opens a saved meal for editing from its name', async () => {
    await saveBreakfast();
    const { wrapper } = createWrapper();
    await render(<SavedMealsSection loggedMeals={[]} />, { wrapper });
    await fireEvent.press(await screen.findByRole('button', { name: 'Edit Usual breakfast' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/saved-meal', params: { id: 'sm1' } });
  });
});

describe('Saved meal builder', () => {
  it('saves today’s breakfast as a meal', async () => {
    const now = new Date().toISOString();
    for (const [id, food_id, grams] of [
      ['a', 'f_0931', 80],
      ['b', 'f_0455', 118],
    ] as const) {
      await foodService.addLogEntry({
        id,
        food_id,
        grams,
        logged_at: now,
        meal: 'breakfast',
        source: 'manual',
        serving_label: null,
        serving_quantity: null,
      });
    }
    await foodService.addLogEntry({
      id: 'c',
      food_id: 'f_1177',
      grams: 85,
      logged_at: now,
      meal: 'dinner',
      source: 'manual',
      serving_label: null,
      serving_quantity: null,
    });
    params.mockReturnValue({ fromMeal: 'breakfast' });
    const { wrapper } = createWrapper();
    await render(<SavedMealModal />, { wrapper });

    expect(await screen.findByDisplayValue('My breakfast')).toBeOnTheScreen();
    expect(screen.getByText('Oats, rolled, dry')).toBeOnTheScreen();
    expect(screen.getByText('Banana, raw')).toBeOnTheScreen();
    expect(screen.queryByText('Chicken breast, cooked')).toBeNull();

    await fireEvent.changeText(screen.getByLabelText('Saved meal name'), 'Oats and banana');
    await fireEvent.changeText(screen.getByLabelText('Grams of Banana, raw'), '100');
    await fireEvent.press(screen.getByRole('button', { name: 'Save meal' }));
    await waitFor(() => expect(router.back).toHaveBeenCalled());

    const [meal] = await savedMealService.list();
    expect(meal).toMatchObject({ name: 'Oats and banana', meal: 'breakfast' });
    expect(meal!.items.map((i) => [i.food_id, i.grams])).toEqual([
      ['f_0931', 80],
      ['f_0455', 100],
    ]);
  });

  it('builds a meal from search and checks it before saving', async () => {
    const { wrapper } = createWrapper();
    await render(<SavedMealModal />, { wrapper });
    await fireEvent.press(screen.getByRole('button', { name: 'Save meal' }));
    expect(screen.getByText('Give the meal a name.')).toBeOnTheScreen();
    expect(screen.getByText('Add at least one food.')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('Saved meal name'), 'Shake');
    await fireEvent.changeText(screen.getByLabelText('Search foods'), 'whey');
    await fireEvent.press(await screen.findByText('Whey protein powder'));
    expect(screen.getByLabelText('Grams of Whey protein powder').props.value).toBe('30');
    await fireEvent.press(screen.getByRole('radio', { name: 'Snacks' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save meal' }));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(await savedMealService.list()).toMatchObject([{ name: 'Shake', meal: 'snack' }]);
  });

  it('renames, removes a food and archives', async () => {
    await saveBreakfast();
    params.mockReturnValue({ id: 'sm1' });
    const { wrapper } = createWrapper();
    await render(<SavedMealModal />, { wrapper });
    expect(await screen.findByDisplayValue('Usual breakfast')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('Saved meal name'), 'Light breakfast');
    await fireEvent.press(screen.getByRole('button', { name: 'Remove Whey protein powder' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save meal' }));
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    const [edited] = await savedMealService.list();
    expect(edited!.name).toBe('Light breakfast');
    expect(edited!.items.map((i) => i.food_id)).toEqual(['f_0931']);

    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      buttons?.find((b) => b.text === 'Archive')?.onPress?.();
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Archive' }));
    expect(alert).toHaveBeenCalled();
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(2));
    expect(await savedMealService.list()).toEqual([]);
  });
});
